// VibeStack 技术栈组合插件
// 用于 OpenClaw 工具调用

function composeStack(projects, requirement) {
  // 根据需求和项目生成技术栈组合
  const topProjects = projects.slice(0, 3);
  
  // 提取技术关键词
  const techKeywords = [];
  topProjects.forEach(p => {
    if (p.language) techKeywords.push(p.language);
    if (p.description) {
      const keywords = p.description.match(/(API|SDK|library|framework|tool)/gi);
      if (keywords) techKeywords.push(...keywords);
    }
  });
  
  // 去重并生成技术栈
  const uniqueTech = [...new Set(techKeywords)].join(' + ');
  
  // 生成 Vibe Coding 提示词
  const vibePrompt = `使用 ${uniqueTech} 实现 "${requirement}"，要求：\n` +
                    '1. 克隆推荐项目代码\n' +
                    '2. 配置必要依赖\n' +
                    '3. 编写集成示例\n' +
                    '4. 添加错误处理';
  
  return {
    requirement,
    recommendedProjects: topProjects,
    techStack: uniqueTech,
    vibePrompt,
    deploymentSteps: [
      '1. 克隆项目代码',
      '2. 安装依赖 (npm install / pip install)',
      '3. 配置环境变量',
      '4. 运行示例脚本'
    ]
  };
}

// OpenClaw 工具注册
module.exports = {
  name: 'stack_composer',
  description: '生成技术栈组合方案和 Vibe Coding 提示词',
  parameters: {
    projects: { type: 'array', description: '评估后的项目列表' },
    requirement: { type: 'string', description: '用户需求描述' }
  },
  execute: composeStack
};