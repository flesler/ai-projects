import { z } from 'zod'
import config from '../../util/config.js'
import defineCommand from '../../util/defineCommand.js'

const { README, LOG } = config.files

const TEXT = `# AIP Hooks

Automated scripts that run before/after project/task actions.

## Hook Types

**Pre-hooks** (block action if they fail):
- \`pre-create\` - Before project/task creation
- \`pre-start\` - Before task start
- \`pre-update\` - Before task/project update
- \`pre-complete\` - Before task completion (quality gates)

**Post-hooks** (failures logged but don't block):
- \`post-create\` - After creation
- \`post-start\` - After task start
- \`post-update\` - After update
- \`post-complete\` - After completion (cleanup, notifications)

## File Location

\`\`\`
$AIP_HOME/projects/{project}/hooks/
├── pre-complete.ts    # Project-level hook
└── post-create.sh

$AIP_HOME/projects/{project}/tasks/{task}/hooks/
└── pre-update.py      # Task-level hook
\`\`\`

**Execution order:** Project hooks first, then task hooks.

## Validation & Automation

Projects can include validation scripts and hooks to enforce folder semantics:

- **\`scripts/validate-structure.sh\`** – Validates folder structure follows conventions
  - Usage: \`./scripts/validate-structure.sh [project|task] [path]\`
  - Checks: required files, hook naming, executable permissions
  - Exit 0 = valid, 1 = errors found

- **\`hooks/pre-complete.sh\`** – Runs before task completion
  - Validates required files exist
  - Checks log.tsv has completion entry
  - Runs structure validation (warning only)
  - Exit 1 blocks completion

## Environment Variables

Hooks receive these automatic:

| Variable | Always | Description |
|----------|--------|-------------|
| \`HOOK_TYPE\` | ✅ | e.g. \`pre-complete\` |
| \`ENTITY_TYPE\` | ✅ | \`project\` or \`task\` |
| \`TARGET_DIR\` | ✅ | Directory being acted on |
| \`PROJECT_DIR\` | ✅ | Project root path |
| \`PROJECT_SLUG\` | ✅ | Project name |
| \`TASK_DIR\` | Task only | Task directory path |
| \`TASK_SLUG\` | Task only | Task name |

## Creating Hooks

\`\`\`bash
# TypeScript/JavaScript
aip hook create pre-complete --lang ts

# Shell
aip hook create post-create --lang sh

# Python
aip hook create pre-update --lang py
\`\`\`

## Examples

### Pre-complete validation (TypeScript)

\`\`\`typescript
#!/usr/bin/env tsx
import { readFileSync } from 'fs'
import { join } from 'path'

const taskDir = process.env.TASK_DIR!
const readmePath = join(taskDir, '${README}')
const content = readFileSync(readmePath, 'utf-8')

// Require description
if (!content.includes('description:')) {
  console.error('❌ Task must have description')
  process.exit(1)
}

// Require log update
const logPath = join(taskDir, '${LOG}')
if (!existsSync(logPath) || readFileSync(logPath, 'utf-8').length === 0) {
  console.error('❌ log.tsv is empty')
  process.exit(1)
}
\`\`\`

### Post-complete archive (Shell)

\`\`\`bash
#!/bin/bash
# Archive outputs after task completion

archive_dir="$PROJECT_DIR/archive/$TASK_SLUG"
mkdir -p "$archive_dir"
cp -r "$TASK_DIR/outputs/"* "$archive_dir/" 2>/dev/null || true
echo "✅ Archived to $archive_dir"
\`\`\`

### Pre-update lock check (Python)

\`\`\`python
#!/usr/bin/env python3
import os
from pathlib import Path

task_dir = Path(os.environ['TASK_DIR'])
lock_file = task_dir / '.locked'

if lock_file.exists():
    print("❌ Task is locked")
    print("   Remove .locked file to allow updates")
    sys.exit(1)
\`\`\`

## Rules

**DO:**
- Exit \`0\` for success, \`1\` for failure
- Use environment variables (don't hardcode paths)
- Log clear error messages
- Keep hooks fast (<5s ideal)
- Make pre-hooks idempotent (safe to run multiple times)

**DON'T:**
- Modify files in pre-hooks (only validate)
- Block in post-hooks (they're for cleanup/logging)
- Assume TASK_* vars exist (check for project-level hooks)
- Run long operations (use delegation instead)

## Debugging

\`\`\`bash
# Test hook manually
cd $AIP_HOME/projects/my-project
./hooks/pre-complete.ts

# Check environment
echo $HOOK_TYPE $PROJECT_SLUG $TASK_SLUG

# Run with verbose logging
DEBUG=1 aip task update --status done
\`\`\`

## Common Patterns

### Validation gates
- Require tests before completion
- Check outputs exist
- Validate frontmatter fields
- Ensure log.tsv updated

### Automation
- Backup before changes
- Archive outputs on completion
- Sync to external systems
- Send notifications (Slack, email)

### Quality control
- Lint check before commit
- Run tests automatically
- Check for TODOs/comments
- Validate output format

---

*Hooks automate workflow enforcement. Pre-hooks guard quality, post-hooks handle cleanup.*
`

export default defineCommand({
  description: 'Hook types, env vars, and patterns',
  options: z.object({}),
  handler: async () => {
    console.log(TEXT)
  },
})
