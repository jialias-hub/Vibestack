// VibeStack 二进制项目评估器
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

class BinaryEvaluator {
  constructor(githubToken) {
    this.githubToken = githubToken;
    this.readmeCache = new Map();
  }

  checkTechStack(project, targetTech = [], readmeSnapshot = null) {
    if (!Array.isArray(targetTech) || targetTech.length === 0) return 1;
    const searchText = this.buildProjectSearchText(project, readmeSnapshot);
    const projLang = (project.language || '').toLowerCase();

    return targetTech.some((tech) => {
      const normalized = String(tech || '').toLowerCase();
      return projLang.includes(normalized) || searchText.includes(normalized);
    }) ? 1 : 0;
  }

  checkFunction(project, targetFunctions = [], readmeSnapshot = null) {
    if (!Array.isArray(targetFunctions) || targetFunctions.length === 0) return 1;
    const searchText = this.buildProjectSearchText(project, readmeSnapshot);

    return targetFunctions.some((func) => {
      const normalized = String(func || '').toLowerCase();
      return searchText.includes(normalized);
    }) ? 1 : 0;
  }

  checkLicense(project, targetLicense) {
    if (!targetLicense) return 1;
    const projLicense = project.license?.spdx_id;
    return projLicense === targetLicense ? 1 : 0;
  }

  checkMaintenance(project) {
    if (!project.updated_at) return 0;
    const updateTs = new Date(project.updated_at).getTime();
    const ninetyDaysAgo = Date.now() - 90 * 24 * 3600 * 1000;
    return updateTs > ninetyDaysAgo ? 1 : 0;
  }

  checkQuality(project) {
    return project.stargazers_count >= 100 ? 1 : 0;
  }

  checkDocumentation(project, readmeSnapshot = null) {
    const projDesc = (project.description || '').toLowerCase();
    const hasWiki = project.has_wiki;
    if (projDesc.includes('docs') || projDesc.includes('documentation') || projDesc.includes('quickstart') || hasWiki) {
      return 1;
    }
    return readmeSnapshot?.exists ? 1 : 0;
  }

  checkDeployment(project, targetDeploy = [], readmeSnapshot = null) {
    if (!Array.isArray(targetDeploy) || targetDeploy.length === 0) return 1;
    const searchText = this.buildProjectSearchText(project, readmeSnapshot);
    return targetDeploy.some((deploy) => searchText.includes(String(deploy || '').toLowerCase())) ? 1 : 0;
  }

  async checkSecurity(project) {
    try {
      const { stdout } = await execPromise(
        `curl -s -H "Authorization: token ${this.githubToken}" ` +
        `"https://api.github.com/repos/${project.full_name}/security/vulnerabilities"`
      );
      const vulnerabilities = JSON.parse(stdout);
      return Array.isArray(vulnerabilities) && vulnerabilities.length === 0 ? 1 : 0;
    } catch {
      return 1;
    }
  }

  async checkTests(project) {
    try {
      const { stdout } = await execPromise(
        `curl -s -H "Authorization: token ${this.githubToken}" ` +
        `"https://api.github.com/repos/${project.full_name}/contents/tests"`
      );
      const tests = JSON.parse(stdout);
      return Array.isArray(tests) && tests.length > 0 ? 1 : 0;
    } catch {
      return 0;
    }
  }

  async checkDependencies(project) {
    if ((project.language || '').toLowerCase() !== 'python') return 1;

    try {
      const { stdout: reqStdout } = await execPromise(
        `curl -s -H "Authorization: token ${this.githubToken}" ` +
        `"https://api.github.com/repos/${project.full_name}/contents/requirements.txt"`
      );
      const reqFile = JSON.parse(reqStdout);
      if (!reqFile.download_url) return 1;

      const { stdout: contentStdout } = await execPromise(`curl -s "${reqFile.download_url}"`);
      const deps = contentStdout.split('\n').filter((line) => line.trim() && !line.startsWith('#'));
      return deps.length <= 20 ? 1 : 0;
    } catch {
      return 1;
    }
  }

  async fetchReadmeSnapshot(project) {
    if (!project?.full_name) return null;
    if (this.readmeCache.has(project.full_name)) {
      return this.readmeCache.get(project.full_name);
    }

    try {
      const authHeader = this.githubToken ? ` -H "Authorization: token ${this.githubToken}"` : '';
      const { stdout } = await execPromise(
        `curl -s${authHeader} "https://api.github.com/repos/${project.full_name}/readme"`
      );
      const payload = JSON.parse(stdout || '{}');
      const decoded = payload.content
        ? Buffer.from(String(payload.content).replace(/\n/g, ''), 'base64').toString('utf8')
        : '';
      const snapshot = {
        exists: Boolean(payload.name),
        snippet: this.sanitizeReadme(decoded),
      };
      this.readmeCache.set(project.full_name, snapshot);
      return snapshot;
    } catch {
      const snapshot = { exists: false, snippet: '' };
      this.readmeCache.set(project.full_name, snapshot);
      return snapshot;
    }
  }

  sanitizeReadme(content = '') {
    return String(content || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`]*`/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/[>#*_\-|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .slice(0, 12000);
  }

  buildProjectSearchText(project, readmeSnapshot = null) {
    return [
      project.name,
      project.full_name,
      project.language,
      project.description,
      Array.isArray(project.topics) ? project.topics.join(' ') : '',
      readmeSnapshot?.snippet || '',
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  async generateVector(project, requirements, options = {}) {
    const readmeSnapshot = options.enableReadme ? await this.fetchReadmeSnapshot(project) : null;

    const vector = [
      this.checkTechStack(project, requirements.techStack || [], readmeSnapshot),
      this.checkFunction(project, requirements.functionKeywords || [], readmeSnapshot),
      this.checkLicense(project, requirements.licensePrefer),
      this.checkMaintenance(project),
      this.checkQuality(project),
      this.checkDocumentation(project, readmeSnapshot),
      this.checkDeployment(project, requirements.deployRequire || [], readmeSnapshot),
      await this.checkSecurity(project),
      await this.checkTests(project),
      await this.checkDependencies(project),
    ];

    return {
      vector,
      readmeMatched: Boolean(readmeSnapshot?.snippet),
    };
  }

  async evaluateProjects(projects, requirements) {
    const sortedProjects = [...projects].sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0));
    const readmeCandidates = new Set(sortedProjects.slice(0, 12).map((project) => project.full_name));
    const evaluated = [];

    for (const project of sortedProjects) {
      const { vector, readmeMatched } = await this.generateVector(project, requirements, {
        enableReadme: readmeCandidates.has(project.full_name),
      });
      evaluated.push({
        ...project,
        binaryVector: vector,
        readmeMatched,
      });
    }

    return evaluated;
  }

  filterByVector(evaluatedProjects) {
    return evaluatedProjects.filter(({ binaryVector }) => {
      const keyDimensions = binaryVector.slice(0, 4);
      const nonKeyDimensions = binaryVector.slice(4);
      return keyDimensions.every((v) => v === 1) && nonKeyDimensions.filter((v) => v === 1).length >= 4;
    });
  }
}

module.exports = BinaryEvaluator;
