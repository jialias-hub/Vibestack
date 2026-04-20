# task_309 Scene Bundle Candidate Report

## Summary

- requestTimeSelectionEnabled: false
- candidateSelectionMode: disabled
- readyBundleCount: 6
- pendingBundleCount: 4
- oldPolicyStillPresent: true

## Ready Themes

- T01
- T02
- T03
- T04
- T05
- T10

## Pending Themes

- T06
- T07
- T08
- T09

## Runtime Theme Comparison

- themesWithNewCandidate: traffic_safety, fire_emergency_safety, anti_drowning, food_safety
- themesOnlyInOldPolicy: network_safety, campus_safety, natural_disaster_safety, mental_health

## Guardrail Checks

- fixedLocalityLeakDetected: false
- evidenceBodyLeakDetected: false
- pendingThemeSelected: false

## Compile Warnings

- T06 仍为 pending，不进入 ready 候选
- T07 仍为 pending，不进入 ready 候选
- T08 仍为 pending，不进入 ready 候选
- T09 仍为 pending，不进入 ready 候选
