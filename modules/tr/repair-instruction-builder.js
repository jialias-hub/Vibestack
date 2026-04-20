const { REPAIR_INSTRUCTION_SCHEMA_VERSION } = require("./contracts");

function compactObject(value) {
  const entries = Object.entries(value || {}).filter(([, item]) => {
    if (item === null || item === undefined) {
      return false;
    }
    if (Array.isArray(item)) {
      return item.length > 0;
    }
    if (typeof item === "string") {
      return item.length > 0;
    }
    if (typeof item === "object") {
      return Object.keys(item).length > 0;
    }
    return true;
  });

  return Object.fromEntries(entries);
}

function uniqueStrings(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function trimText(value, maxLength = 120) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) {
    return "";
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 1))}…`;
}

function readPackKind(handoff) {
  return handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind
    || handoff?.context_brief?.packKindDecision?.resolvedPackKind
    || null;
}

function readSceneBundle(handoff) {
  return handoff?.context_brief?.sceneBundle || null;
}

function readLockedTheme(handoff) {
  const sceneBundle = readSceneBundle(handoff);
  return sceneBundle?.runtimeThemeId
    || sceneBundle?.themeId
    || handoff?.context_brief?.topic?.primaryTheme
    || null;
}

function readLockedDeliveryMode(handoff) {
  const sceneBundle = readSceneBundle(handoff);
  return sceneBundle?.deliveryMode
    || handoff?.context_brief?.output?.deliveryMode
    || handoff?.request_meta?.deliveryMode
    || null;
}

function readLockedAudienceMode(handoff) {
  const sceneBundle = readSceneBundle(handoff);
  return sceneBundle?.audienceMode
    || handoff?.context_brief?.audience?.audienceMode
    || handoff?.context_brief?.voice?.audienceMode
    || null;
}

function summarizeRequiredPoint(point) {
  return trimText(
    point?.compressedText
      || point?.canonicalText
      || point?.summary
      || point?.text
      || point?.pointId
      || point?.pointKey
      || "",
    120
  );
}

function normalizeRepairIssue(issue) {
  return compactObject({
    issueId: issue?.issueId || null,
    issueType: issue?.issueType || null,
    summary: trimText(issue?.summary || issue?.repairHint || "", 120),
    linkedPointId: issue?.linkedPointId || issue?.pointId || null,
    targetPath: issue?.targetPath || null
  });
}

function collectRelevantRequiredPoints(issues, handoff) {
  const requiredPoints = Array.isArray(handoff?.locked_core?.requiredPoints)
    ? handoff.locked_core.requiredPoints
    : [];
  const linkedPointIds = uniqueStrings(issues
    .map((issue) => issue?.linkedPointId || issue?.pointId || null)
    .filter(Boolean));
  let selected = linkedPointIds.length > 0
    ? requiredPoints.filter((item) => linkedPointIds.includes(item.pointId || item.pointKey))
    : [];

  const requiresRestoreTargets = issues.some((issue) => /missing|boundary|reminder|module|weather|theme_ladder|help_channel|coordination|traffic_action/i.test(String(issue?.issueType || "")));
  if (selected.length === 0 && requiresRestoreTargets) {
    const mustKeepIds = getRepairMustKeep(handoff);
    selected = requiredPoints.filter((item) => mustKeepIds.includes(item.pointId || item.pointKey));
  }

  return selected;
}

function buildRequiredPointsToRestore(issues, handoff) {
  return collectRelevantRequiredPoints(issues, handoff)
    .slice(0, 6)
    .map((item) => compactObject({
      pointId: item.pointId || item.pointKey || null,
      summary: summarizeRequiredPoint(item)
    }));
}

function buildRequiredWeatherActions(issues, handoff) {
  const hasWeatherIssue = issues.some((issue) => /weather/i.test(String(issue?.issueType || "")));
  if (!hasWeatherIssue) {
    return [];
  }

  const weatherPattern = /(weather|rain|storm|thunder|wind|snow|ice|heat|cold|台风|暴雨|雷|大风|积水|高温|低温|天气)/i;
  const requiredPoints = collectRelevantRequiredPoints(issues, handoff);
  const weatherPoints = (requiredPoints.length > 0
    ? requiredPoints
    : (Array.isArray(handoff?.locked_core?.requiredPoints) ? handoff.locked_core.requiredPoints : []))
    .filter((item) => weatherPattern.test(item?.pointId || item?.pointKey || "")
      || weatherPattern.test(summarizeRequiredPoint(item)));

  return weatherPoints.slice(0, 4).map((item) => summarizeRequiredPoint(item)).filter(Boolean);
}

function buildRequiredSceneBoundary(issues, handoff) {
  const sceneBundle = readSceneBundle(handoff);
  const boundaryPattern = /(boundary|scene|crossing|route|pickup|guardianship|seek_help|coordination|behavior|gate|road|过街|路口|校门口|接送|动作|边界|求助|家校|放学|场景)/i;
  const boundaryHints = collectRelevantRequiredPoints(issues, handoff)
    .filter((item) => boundaryPattern.test(item?.pointId || item?.pointKey || "")
      || boundaryPattern.test(summarizeRequiredPoint(item)))
    .slice(0, 4)
    .map((item) => summarizeRequiredPoint(item))
    .filter(Boolean);

  return compactObject({
    primaryScene: sceneBundle?.sceneFocus?.primaryRiskScene
      || sceneBundle?.sceneFocus?.scene
      || null,
    boundaryHints
  });
}

function buildPreferredOperations(issues) {
  return uniqueStrings(issues.map((issue) => mapOperation(issue?.issueType)));
}

function readRepairStrategies(handoff) {
  return handoff?.pack_authoring_prompt?.repairStrategies
    && typeof handoff.pack_authoring_prompt.repairStrategies === "object"
    ? handoff.pack_authoring_prompt.repairStrategies
    : {};
}

function readAudienceBoundaryGuardrail(handoff, lockedAudienceMode, lockedDeliveryMode) {
  const strategies = readRepairStrategies(handoff);
  const guardrails = strategies.audienceModeGuardrails
    && typeof strategies.audienceModeGuardrails === "object"
    ? strategies.audienceModeGuardrails
    : {};
  const candidateKeys = uniqueStrings([
    lockedAudienceMode,
    lockedDeliveryMode
  ]);

  for (const key of candidateKeys) {
    if (guardrails[key]) {
      return compactObject({
        mode: key,
        repairHint: guardrails[key].repairHint || null,
        forbiddenPhrases: Array.isArray(guardrails[key].forbiddenPhrases)
          ? guardrails[key].forbiddenPhrases.filter(Boolean)
          : [],
        requiredTone: guardrails[key].requiredTone || null
      });
    }
  }

  return null;
}

function readThemeBoundaryGuardrails(handoff) {
  const strategies = readRepairStrategies(handoff);
  return Array.isArray(strategies.themeBoundaryGuardrails)
    ? strategies.themeBoundaryGuardrails.filter(Boolean)
    : [];
}

function readRequiredPointRepairPolicy(handoff) {
  const strategies = readRepairStrategies(handoff);
  const policy = strategies.requiredPointRepairPolicy
    && typeof strategies.requiredPointRepairPolicy === "object"
    ? strategies.requiredPointRepairPolicy
    : null;
  if (!policy) {
    return null;
  }

  return compactObject({
    onlyRestoreListedPoints: Boolean(policy.onlyRestoreListedPoints),
    mustUsePointSummaries: Boolean(policy.mustUsePointSummaries),
    doNotRewriteUnrelatedSections: Boolean(policy.doNotRewriteUnrelatedSections),
    targetPointCoverage: policy.targetPointCoverage || null
  });
}

function readRepairPatchPolicy(handoff) {
  const strategies = readRepairStrategies(handoff);
  const policy = strategies.repairPatchPolicy
    && typeof strategies.repairPatchPolicy === "object"
    ? strategies.repairPatchPolicy
    : null;
  if (!policy) {
    return null;
  }

  return compactObject({
    patchScope: policy.patchScope || null,
    preserveUnflaggedParagraphs: policy.preserveUnflaggedParagraphs ?? null,
    lockedParagraphBoundaries: policy.lockedParagraphBoundaries ?? null,
    allowFullRewrite: policy.allowFullRewrite ?? null,
    allowedRewriteTargets: Array.isArray(policy.allowedRewriteTargets)
      ? policy.allowedRewriteTargets.filter(Boolean)
      : []
  });
}

function readFinisherPatchPolicy(handoff) {
  const strategies = readRepairStrategies(handoff);
  const policy = strategies.finisherPatchPolicy
    && typeof strategies.finisherPatchPolicy === "object"
    ? strategies.finisherPatchPolicy
    : null;
  if (!policy) {
    return null;
  }

  return compactObject({
    patchScope: policy.patchScope || null,
    preserveUnflaggedParagraphs: policy.preserveUnflaggedParagraphs ?? null,
    lockedParagraphBoundaries: policy.lockedParagraphBoundaries ?? null,
    allowFullRewrite: policy.allowFullRewrite ?? null,
    allowedRewriteTargets: Array.isArray(policy.allowedRewriteTargets)
      ? policy.allowedRewriteTargets.filter(Boolean)
      : []
  });
}

function readRepairExpressionPolicy(handoff) {
  const plan = handoff?.context_brief?.compiledGenerationTaskPlan
    || handoff?.expression_preferences?.runtimeExecutionPlan?.compiledGenerationTaskPlan
    || handoff?.expression_preferences?.contractRuntimeSnapshot?.compiledGenerationTaskPlan
    || null;
  const freedom = plan?.expressionFreedom && typeof plan.expressionFreedom === "object"
    ? plan.expressionFreedom
    : null;
  if (!plan?.expressionMode || !freedom) {
    return null;
  }

  return compactObject({
    expressionMode: plan.expressionMode,
    preserveNaturalExpression: true,
    preserveSceneSpeech: true,
    allowLocalPolishing: Boolean(freedom.allowPolishing),
    avoidMechanicalChecklist: Boolean(freedom.avoidMechanicalChecklist),
    avoidRuleCompressionSentence: Boolean(freedom.avoidRuleCompressionSentence),
    avoidOverNormalizedRewrite: true,
    avoidFullTemplateRewrite: true
  });
}

function splitNaturalParagraphs(text) {
  const source = String(text || "");
  if (!source.trim()) {
    return [];
  }

  return source
    .split(/\n\s*\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildSubmittedParagraphSnapshot(handoff) {
  const submittedDraft = handoff?.submitted_draft || {};
  const bodyParagraphs = splitNaturalParagraphs(submittedDraft.body);
  const sectionParagraphs = Array.isArray(submittedDraft.sections)
    ? submittedDraft.sections
      .map((item) => {
        if (typeof item === "string") {
          return item.trim();
        }
        return typeof item?.content === "string" ? item.content.trim() : "";
      })
      .filter(Boolean)
    : [];
  const paragraphs = (bodyParagraphs.length > 0 ? bodyParagraphs : sectionParagraphs)
    .slice(0, 6)
    .map((text, index) => compactObject({
      paragraphId: `paragraph_${index + 1}`,
      index,
      text: trimText(text, 140)
    }));

  return compactObject({
    paragraphCount: paragraphs.length,
    paragraphs
  });
}

function mapOperation(issueType) {
  const mapping = {
    missing_required_point: "append_required_point",
    fact_drift: "replace_fact_phrase",
    prohibited_claim: "delete_prohibited_claim",
    time_fact_overreach: "replace_fact_phrase",
    immutable_segment_changed: "restore_immutable_segment",
    channel_overlimit: "shorten_channel_length",
    pack_structure_missing: "append_required_point",
    audience_action_mismatch: "rewrite_to_safe_actor_boundary",
    age_behavior_boundary_missing: "append_required_point",
    behavior_boundary_missing: "append_required_point",
    help_channel_missing: "append_required_point",
    home_school_coordination_missing: "append_required_point",
    audience_language_too_abstract: "rewrite_for_age_fit",
    regional_visibility_missing: "append_regional_signal",
    dismissal_title_format_missing: "rewrite_title_format",
    dismissal_theme_count_missing: "expand_theme_visibility",
    dismissal_locality_visibility_missing: "append_regional_signal",
    dismissal_weather_role_missing: "append_weather_role_signal",
    dismissal_parent_group_tone_missing: "rewrite_parent_group_tone",
    dismissal_grade_fit_missing: "rewrite_for_age_fit",
    dismissal_action_boundary_missing: "append_required_point",
    dismissal_length_budget_exceeded: "shorten_channel_length",
    dismissal_forbidden_pattern_detected: "delete_prohibited_claim",
    dismissal_strict_immutable_changed: "restore_immutable_segment",
    dismissal_body_empty: "restore_minimum_body",
    packkind_scene_mismatch: "rewrite_packkind_shape",
    dismissal_topic_overexpanded: "collapse_to_single_scene",
    action_point_limit_exceeded: "trim_action_points",
    weekly_recap_missing: "append_weekly_recap",
    home_school_reminder_missing: "append_home_school_reminder",
    holiday_required_module_missing: "append_required_module",
    weather_role_mismatch: "align_weather_role",
    locality_expression_overclaim: "remove_locality_overclaim",
    audience_mode_mismatch: "rewrite_audience_mode",
    tone_fit_missing: "rewrite_tone_fit",
    mechanicalCanonicalCopyDetected: "rewrite_to_scene_speech",
    ruleCompressionSentenceDetected: "rewrite_to_scene_speech",
    sceneSpeechAbsentDetected: "rewrite_to_scene_speech",
    templateFillStyleDetected: "rewrite_speech_skeleton_slot",
    weatherActionSceneMismatchDetected: "replace_scene_mismatched_weather_action",
    localityGuidanceOralizationMissing: "rewrite_locality_guidance_for_oral_delivery",
    finisherTemplateAppendDetected: "remove_template_append",
    finisherOverNormalizedDetected: "restore_scene_speech_tone"
  };

  return mapping[issueType] || "append_required_point";
}

function isShortChannelHandoff(handoff) {
  return Boolean(handoff.expression_preferences?.compressionMode);
}

function getDraftCheckContract(handoff) {
  return handoff?.expression_preferences?.draftCheckContract || null;
}

function getRepairMustKeep(handoff) {
  const draftCheckContract = getDraftCheckContract(handoff);
  if (draftCheckContract?.packKind === "dismissal_1m" && draftCheckContract?.scenario === "traffic_safety") {
    return (draftCheckContract.exactRequired || []).map((item) => item.pointId).filter(Boolean);
  }

  return handoff.locked_core.requiredPoints.map((item) => item.pointId);
}

function buildInstruction(issue, handoff, issues) {
  const shortChannel = isShortChannelHandoff(handoff);
  const hasChannelOverlimit = issues.some((item) => item.issueType === "channel_overlimit");
  const scenario = handoff?.request_meta?.scenario || null;
  const packKind = handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind || null;
  const linkedPointId = issue?.linkedPointId || null;
  const draftCheckContract = getDraftCheckContract(handoff);

  if (issue.issueType === "missing_required_point") {
    if (issue.semanticAssistOutcome === "semantic_uncertain_repair_hint" && issue.repairHint) {
      return issue.repairHint;
    }
    if (packKind === "dismissal_1m" && scenario === "traffic_safety" && draftCheckContract) {
      if (linkedPointId === "traffic_safety.road_crossing_boundary") {
        return "只补过街或路口动作边界，可直接补成“过街先看清，不抢行不横穿”或“路口先停一停，再看清再走”，不要整段重写。";
      }
      if (linkedPointId === "traffic_safety.pickup_route_order") {
        return "只补接送或路线秩序动作，按 requiredPointsToRestore 的 summary 补成等价短句，不要整段重写。";
      }
    }
    if (packKind === "weekly_5m" && scenario === "fire_emergency_safety" && linkedPointId === "shared.school_family_coordination") {
      return "补上一句自然家校联动短句，优先直接补成“回家后也请家长再提醒一次，家里一起看看插座、电器和火源”，不要只写抽象的家校协同。";
    }
    if (packKind === "weekly_5m" && scenario === "fire_emergency_safety" && linkedPointId === "fire_emergency_safety.basic_escape_boundary") {
      return "补上一句最小逃生边界，优先直接补成“逃生时不折返、不乘电梯”或“先走楼梯，不回头拿东西”，不要扩成消防培训长文。";
    }
    if (shortChannel && hasChannelOverlimit) {
      return "先压缩非锁定内容，再用更短动作词补回缺失必含点；允许压缩表达，但不得缺失动作意图。";
    }

    return "把缺失的必含要点补回草稿，并保持其他锁定边界不变。";
  }
  if (issue.issueType === "fact_drift") {
    return "把草稿中的事实表达替换成已锁定的事实短语，不得新增事实。";
  }
  if (issue.issueType === "prohibited_claim") {
    return "删除违规表达，改为中性合规表述。";
  }
  if (issue.issueType === "time_fact_overreach") {
    return "删除或改写未经核验的时间/预警结论，只保留已验证动态事实。";
  }
  if (issue.issueType === "immutable_segment_changed") {
    if (packKind === "dismissal_1m" && draftCheckContract) {
      return "只恢复强锁定片段原文，不要把普通提醒句全部修回旧模板。";
    }
    return "恢复被篡改的锁定片段原文。";
  }
  if (issue.issueType === "dismissal_title_format_missing") {
    return "把标题改成简短清楚的安全提醒格式，优先保留“提醒”或“安全”字样，不要写成长通知标题。";
  }
  if (issue.issueType === "dismissal_theme_count_missing") {
    return "只补缺失主题的最小可见短句，让每个计划主题至少出现一次动作或风险提示，不要把正文重写成长文。";
  }
  if (issue.issueType === "dismissal_locality_visibility_missing") {
    return "补一层可感知的放学场景，例如校门口、路口、放学路上或接送点，不编造具体地名。";
  }
  if (issue.issueType === "dismissal_weather_role_missing") {
    return "若天气是已编译角色，只补一句天气相关动作，不要把正文改成天气专稿。";
  }
  if (issue.issueType === "dismissal_parent_group_tone_missing") {
    return "把语气改成老师在家长群的短提醒，删除正式通知和制度口吻。";
  }
  if (issue.issueType === "dismissal_grade_fit_missing") {
    return "改成更短、更直接、更适合当前学段理解的动作句，不要只写抽象原则。";
  }
  if (issue.issueType === "dismissal_action_boundary_missing") {
    return "补一条孩子和家长立刻能做的动作边界，优先用“先…、别…、不…”这类短句，不要整段重写。";
  }
  if (issue.issueType === "dismissal_length_budget_exceeded") {
    return "优先压缩成1分钟短提醒，删除重复背景和解释句，保留主风险、动作边界和当前受众承接。";
  }
  if (issue.issueType === "dismissal_forbidden_pattern_detected") {
    return "删除备选版本、AI自述和多方案串接，只保留一个可直接发送的成稿版本。";
  }
  if (issue.issueType === "dismissal_strict_immutable_changed") {
    return "只恢复真正强合规的锁定片段；标题不属于强合规 immutable，不要误恢复标题旧文。";
  }
  if (issue.issueType === "dismissal_body_empty") {
    return "先恢复最小可审正文，至少写出一个主风险、一条动作边界和一句符合当前受众模式的承接。";
  }
  if (issue.issueType === "packkind_scene_mismatch") {
    return "按当前位形重排正文结构：1分钟回到单主风险，5分钟回到周度三段，30分钟回到专题四大模块，不要只补关键词。";
  }
  if (issue.issueType === "dismissal_topic_overexpanded") {
    return "把并列多主题压回一个主风险场景，只保留这个主场景下最关键的动作点。";
  }
  if (issue.issueType === "action_point_limit_exceeded") {
    return "删除超额动作点，只保留当前位形允许的最关键动作边界。";
  }
  if (issue.issueType === "weekly_recap_missing") {
    return "只补一段自然的本周复盘，让周提醒先有回看，再接周末预警，不要整段重写。";
  }
  if (issue.issueType === "home_school_reminder_missing") {
    return "只补一句自然家校承接，不写成家长任务清单，也不要整段重写。";
  }
  if (issue.issueType === "holiday_required_module_missing") {
    return "补齐 holiday_30m 缺失的核心模块，至少把风险警示、行为规范、应急处置、家校责任补全。";
  }
  if (issue.issueType === "weather_role_mismatch") {
    return "把天气写回当前编译角色：该做背景就做背景，该做主线时要带动作边界，不要空写预警。";
  }
  if (issue.issueType === "locality_expression_overclaim") {
    return "删掉超出允许边界的属地表达，不编造具体地点，不把属地写成拍板主题。";
  }
  if (issue.issueType === "audience_mode_mismatch") {
    return "只按 lockedAudienceMode 修正错位语句，不要切换受众模式，也不要整段重写。";
  }
  if (issue.issueType === "tone_fit_missing") {
    return "删掉通知、公文、制度转发口吻，改成符合当前受众模式的自然说明。";
  }
  if (issue.issueType === "mechanicalCanonicalCopyDetected" || issue.issueType === "ruleCompressionSentenceDetected") {
    return "把规则清单句改成老师当面提醒的自然说法，允许顺着动作顺序改写，但不要漏掉核心动作语义。";
  }
  if (issue.issueType === "sceneSpeechAbsentDetected") {
    return "补出放学前真实开口提醒的场景感，写成老师此刻会怎么说，不要只把规则点并列摆出来。";
  }
  if (issue.issueType === "templateFillStyleDetected") {
    return "只修模板填空腔所在槽位：开头不要写“把某主题记牢”或“请同步提醒”，改成当前受众、当前放学场景下自然开口；动作核心语义不变，不要整段重写成规则稿。";
  }
  if (issue.issueType === "weatherActionSceneMismatchDetected") {
    return "只替换错位天气动作，保留放学即时路途风险提醒，不写居家、假期或专题课内容。";
  }
  if (issue.issueType === "localityGuidanceOralizationMissing") {
    return "把属地 guidance 改成可以直接说出口的自然句子，不保留编译材料腔。";
  }
  if (issue.issueType === "finisherTemplateAppendDetected" || issue.issueType === "finisherOverNormalizedDetected") {
    return "删除统一模板补句，保留原稿已有自然节奏，只修当前问题点，不要把正文改回规整通知稿。";
  }
  if (issue.issueType === "channel_overlimit") {
    if (shortChannel) {
      const targetWordLimit = issue.targetWordLimit || handoff.expression_preferences?.targetWordLimit || handoff.expression_preferences?.wordLimit || 120;
      const compressionMode = issue.compressionMode || handoff.expression_preferences?.compressionMode || "tight";
      return `先压缩到建议目标 ${targetWordLimit} 字附近，优先删除客套开场、背景说明、完整 contact_block 与政策锚点；保留锁定片段，必含点允许用更短表达，不得缺失。当前短渠道压缩模式：${compressionMode}。`;
    }

    return "压缩草稿长度到渠道限制以内，不得删除必含点。";
  }
  if (issue.issueType === "pack_structure_missing") {
    if (issue.packKind === "weekly_5m") {
      return "只补齐“本周回看 + 接下来几天和周末提醒 + 家校承接”三段位形，再压缩非锁定内容，不要整段重写。";
    }
    if (issue.packKind === "holiday_30m") {
      return "先补齐政策锚点、课堂讲解、互动、家校协同和台账留痕结构，再调整正文长度。";
    }
    return "按当前 1530 Pack 的结构要求补回缺失结构信号。";
  }
  if (issue.issueType === "audience_action_mismatch") {
    return "删除或改写超出当前对象能力边界的处置动作；若必须保留该动作，必须明确执行主体是老师、班主任或教职工。";
  }
  if (issue.issueType === "traffic_action_missing") {
    return "只补过街或接送动作边界，按 requiredPointsToRestore 的 summary 补成短句，不要整段重写。";
  }
  if (issue.issueType === "age_behavior_boundary_missing" || issue.issueType === "behavior_boundary_missing") {
    if (packKind === "dismissal_1m" && scenario === "anti_bullying") {
      return "补上孩子能直接理解的短边界，优先直接补成“别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长”，不要只保留“零容忍 + 求助”。";
    }
    if (packKind === "dismissal_1m" && scenario === "anti_drowning") {
      return "补上涉水边界与应急动作，优先直接补成“远离河塘水坑等危险水域，不私自下水；有人落水先呼救找大人，不盲目施救”。";
    }
    return "补上孩子能直接理解的行为边界，用具体短句写清楚什么行为绝对不能做。";
  }
  if (issue.issueType === "theme_ladder_missing") {
    if (packKind === "dismissal_1m" && scenario === "anti_drowning") {
      return "补出主主题递进：先点明水域/涉水风险，再写“不私自下水”，最后写“有人落水先呼救找大人，不盲目施救”；天气或放学前只作背景，不得抢主主题。";
    }
    return "补出当前主题应有的表达递进，先写主风险，再写边界动作，最后落到求助或协同动作。";
  }
  if (issue.issueType === "help_channel_missing") {
    return "补上明确求助渠道，优先写清第一求助人和至少一个家庭侧求助对象。";
  }
  if (issue.issueType === "home_school_coordination_missing") {
    if (packKind === "weekly_5m" && scenario === "fire_emergency_safety") {
      return "补上家庭侧跟进动作，优先直接写“回家后也请家长再提醒一次，家里一起看看插座、电器和火源”，不要只写空泛配合。";
    }
    return "补上家校协同闭环，明确需要孩子转告家长或家长共同提醒、配合看护。";
  }
  if (issue.issueType === "audience_language_too_abstract") {
    return "把过于抽象、书面化的句子改成更短、更直接、更适合当前学段理解的口令式表达。";
  }
  if (issue.issueType === "regional_visibility_missing") {
    return "在不新增未绑定事实的前提下，补上一层当前地区已允许表达的可见场景信号。";
  }
  return "按锁定边界修复该问题。";
}

function buildApprovedMaterials(issue, handoff) {
  if (issue.linkedPointId) {
    return handoff.locked_core.requiredPoints.filter((item) => item.pointId === issue.linkedPointId);
  }
  if (issue.linkedFactId) {
    return handoff.locked_core.fixedFacts.filter((item) => item.factId === issue.linkedFactId);
  }
  return [];
}

function buildRepairInstruction({ draftCheckRequest, issues, handoffRecord, nextId }) {
  const shortChannel = isShortChannelHandoff(handoffRecord.handoff);
  const mustKeep = getRepairMustKeep(handoffRecord.handoff);
  const orderedIssues = [...issues].sort((left, right) => {
    if (!shortChannel) {
      return 0;
    }

    if (left.issueType === "channel_overlimit" && right.issueType !== "channel_overlimit") {
      return -1;
    }
    if (left.issueType !== "channel_overlimit" && right.issueType === "channel_overlimit") {
      return 1;
    }

    return 0;
  });
  const normalizedIssues = orderedIssues.map((issue) => normalizeRepairIssue(issue));
  const preferredOperations = buildPreferredOperations(orderedIssues);
  const lockedTheme = readLockedTheme(handoffRecord.handoff);
  const lockedDeliveryMode = readLockedDeliveryMode(handoffRecord.handoff);
  const lockedAudienceMode = readLockedAudienceMode(handoffRecord.handoff);
  const requiredPointsToRestore = buildRequiredPointsToRestore(orderedIssues, handoffRecord.handoff);
  const requiredWeatherActions = buildRequiredWeatherActions(orderedIssues, handoffRecord.handoff);
  const requiredSceneBoundary = buildRequiredSceneBoundary(orderedIssues, handoffRecord.handoff);
  const themeBoundaryGuardrails = readThemeBoundaryGuardrails(handoffRecord.handoff);
  const audienceBoundaryGuardrail = readAudienceBoundaryGuardrail(
    handoffRecord.handoff,
    lockedAudienceMode,
    lockedDeliveryMode
  );
  const requiredPointRepairPolicy = readRequiredPointRepairPolicy(handoffRecord.handoff);
  const repairPatchPolicy = readRepairPatchPolicy(handoffRecord.handoff);
  const finisherPatchPolicy = readFinisherPatchPolicy(handoffRecord.handoff);
  const repairExpressionPolicy = readRepairExpressionPolicy(handoffRecord.handoff);
  const submittedParagraphSnapshot = buildSubmittedParagraphSnapshot(handoffRecord.handoff);

  return {
    schemaVersion: REPAIR_INSTRUCTION_SCHEMA_VERSION,
    request_meta: {
      requestId: draftCheckRequest.request_meta.requestId,
      sessionId: draftCheckRequest.request_meta.sessionId,
      traceId: draftCheckRequest.request_meta.traceId,
      draftId: draftCheckRequest.request_meta.draftId,
      repairRound: 1,
      repairTarget: "internal_llm"
    },
    lockedPackKind: readPackKind(handoffRecord.handoff),
    lockedDeliveryMode,
    lockedAudienceMode,
    lockedTheme,
    repairTargetIssues: normalizedIssues,
    failedChecks: normalizedIssues,
    preferredOperations,
    requiredPointsToRestore,
    requiredWeatherActions,
    requiredSceneBoundary,
    themeBoundaryGuardrails,
    audienceBoundaryGuardrail,
    requiredPointRepairPolicy,
    repairPatchPolicy,
    finisherPatchPolicy,
    repairExpressionPolicy,
    submittedParagraphSnapshot,
    forbiddenThemeSwitch: Boolean(lockedTheme),
    forbiddenAudienceSwitch: Boolean(lockedAudienceMode || lockedDeliveryMode),
    locked_boundaries: {
      requiredPoints: handoffRecord.handoff.locked_core.requiredPoints,
      fixedFacts: handoffRecord.handoff.locked_core.fixedFacts,
      prohibitedClaims: handoffRecord.handoff.locked_core.prohibitedClaims,
      immutableSegments: handoffRecord.handoff.locked_core.immutableSegments
    },
    repairActions: orderedIssues.map((issue) => ({
      actionId: nextId("ra"),
      issueId: issue.issueId,
      issueType: issue.issueType,
      linkedPointId: issue.linkedPointId || null,
      summary: trimText(issue.summary || issue.repairHint || "", 120),
      operation: mapOperation(issue.issueType),
      targetPath: issue.targetPath,
      instruction: buildInstruction(issue, handoffRecord.handoff, orderedIssues),
      approvedMaterials: buildApprovedMaterials(issue, handoffRecord.handoff),
      mustKeep,
      mustNotDo: [
        "不得新增未绑定事实",
        "不得改写时间结论",
        "不得改写规则结论"
      ]
    })),
    completionCriteria: {
      mustPassDraftCheck: true,
      maxRepairRounds: 2,
      allowFactChange: false,
      allowTimeDecisionChange: false,
      allowRuleDecisionChange: false
    }
  };
}

module.exports = {
  buildRepairInstruction
};
