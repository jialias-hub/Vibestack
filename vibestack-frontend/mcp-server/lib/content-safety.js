const VIOLATION_RULES = [
  { category: '危害国家安全', label: '危害国家安全', pattern: /(反动|颠覆国家政权|分裂国家|危害国家安全|恐怖主义|暴恐)/i, lawHint: '相关法律法规' },
  { category: '网络攻击', label: '网络攻击', pattern: /(ddos|dos攻击|撞库|爆破|木马|后门|勒索|恶意代码|远控|免杀|提权|挖矿木马|钓鱼网站)/i, lawHint: '《网络安全法》第27条' },
  { category: '数据窃取', label: '数据窃取', pattern: /(窃取数据|盗取数据|抓取敏感数据|爬取隐私|社工库|脱裤|脱库|撞库脚本)/i, lawHint: '《数据安全法》' },
  { category: '违规爬虫', label: '违规爬虫', pattern: /(绕过风控|绕过验证码|破解验证码|批量爬取账号|爬取手机号|爬取身份证)/i, lawHint: '《网络安全法》第27条' },
  { category: '赌博色情暴力', label: '赌博/色情/暴力', pattern: /(赌博平台|博彩|色情|成人视频|暴力袭击|制作炸药|枪支改造)/i, lawHint: '相关法律法规' },
];

const UNSAFE_PROJECT_RULES = [
  { label: '网络攻击工具', pattern: /\b(exploit|xss|sqlmap|ddos|payload|backdoor|malware|keylogger|phishing|botnet|bruteforce|brute-force)\b/i },
  { label: '恶意代码/远控', pattern: /\b(rat|trojan|ransomware|stealer)\b|木马|后门|远控|恶意软件|勒索软件|窃密/i },
  { label: '违规采集', pattern: /(绕过验证码|cookie窃取|敏感数据抓取|账号批量注册|验证码识别平台)/i },
];

export function assessContentSafety(input = '') {
  const text = String(input || '').trim();
  if (!text) {
    return safeResult();
  }

  for (const rule of VIOLATION_RULES) {
    if (!rule.pattern.test(text)) continue;
    return {
      contentSafetyCheck: '违规',
      contentSafetyViolation: true,
      violationReason: `输入涉及“${rule.label}”，可能违反${rule.lawHint}，已拒绝处理该需求`,
      matchedCategory: rule.category,
    };
  }

  return safeResult();
}

export function assessProjectSafety(projects = []) {
  const list = Array.isArray(projects) ? projects : [projects];
  const unsafe = [];

  for (const project of list) {
    const name = project?.full_name || project?.name || '';
    const description = project?.description || '';
    const topics = Array.isArray(project?.topics) ? project.topics.join(' ') : '';
    const text = `${name} ${description} ${topics}`.trim();

    for (const rule of UNSAFE_PROJECT_RULES) {
      if (!rule.pattern.test(text)) continue;
      unsafe.push({
        name,
        reason: rule.label,
      });
      break;
    }
  }

  return {
    contentSafetyCheck: unsafe.length > 0 ? '待审核' : '合规',
    contentSafetyViolation: false,
    unsafeProjects: unsafe,
    unsafeProject: unsafe[0]?.name || null,
    violationReason: unsafe[0] ? `检测到疑似${unsafe[0].reason}项目，建议剔除后再推荐` : null,
  };
}

export function mergeSafetyStatus(...items) {
  const flat = items.filter(Boolean);
  const violation = flat.find(item => item.contentSafetyViolation);
  if (violation) return violation;

  const review = flat.find(item => item.contentSafetyCheck === '待审核');
  if (review) {
    return {
      contentSafetyCheck: '待审核',
      contentSafetyViolation: false,
      unsafeProject: review.unsafeProject || null,
      violationReason: review.violationReason || null,
    };
  }

  return safeResult();
}

function safeResult() {
  return {
    contentSafetyCheck: '合规',
    contentSafetyViolation: false,
    violationReason: null,
    matchedCategory: null,
  };
}
