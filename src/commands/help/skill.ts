import { z } from 'zod'
import pkg from '../../../package.json'
import config from '../../util/config.js'
import defineCommand from '../../util/defineCommand.js'
import { TaskStatus } from '../../util/projects.js'

const statusList = Object.values(TaskStatus).join('|')
const { PROJECTS, TASKS, HOOKS, INPUTS, OUTPUTS, SCRIPTS } = config.dirs
const { README, LOG } = config.files
const aip = Object.keys(pkg.bin)[0]

const TEXT = `# AIP - Project Management Skill

Automated project and task creation with proper structure, front-matter, and file organization.

## Purpose

Streamline creation of new projects and tasks with the correct directory structure, file templates, and front-matter. Ensures consistency across all autonomous work.

## Quick Start

- New user? Run: \`${aip} help quickstart\`
- All commands? Run: \`${aip} help usage\`
- Just for one noun? Run: \`${aip} help usage <noun>\` (e.g., \`${aip} help usage task\`)
- Need EVERYTHING (big)? Run: \`${aip} help api\` - Shows all commands with full option details

## File Structure Overview

\`\`\`
$AIP_HOME/${PROJECTS}/{project-slug}/
├── ${README}\t# Goals + body (YAML frontmatter + markdown content)
├── ${LOG}\t# Chronological log (TSV: date, time, entityType, slug, action, text)
├── ${HOOKS}/\t\t# pre|post-{create,start,update,complete}.*
├── ${INPUTS}/\t# Intermediate/raw data (e.g. API responses, downloads)
├── ${OUTPUTS}/\t# Deliverables (e.g. reports, leads, etc.)
├── ${SCRIPTS}/\t# Automation
└── ${TASKS}/
\t└── {task-slug}/
\t\t├── ${README}\t# Task definition + body
\t\t├── ${LOG}\t# Activity log
\t\t└── ... (same structure)
\`\`\`

## Front-matter Format

\`\`\`yaml
---
name: Clear Title
description: One-line summary
assignee: agent-name
status: ${statusList}
created: YYYY-MM-DD
---
\`\`\`

## Body/Content

Markdown content after frontmatter. See \`aip help quickstart\` for examples of adding body content via CLI.

## Best Practices

**DO:** Concise status entries, update every session, save deliverables to outputs/
**DON'T:** Long paragraphs in status, mix inputs/outputs

## For Agents

Typical workflow: read \`${README}\` for context, check \`${LOG}\` for history, work, and log progress with \`aip log append\`.
`

export default defineCommand({
  description: 'Project management skill for creating and managing projects/tasks',
  options: z.object({
    mode: z.enum(['md', 'claude', 'hermes']).default('md').describe('Output format: md (no header), claude (name+description), hermes (full frontmatter)'),
  }),
  handler: async (opts) => {
    const name = Object.keys(pkg.bin)[0]

    if (opts.mode === 'md') {
      console.log(TEXT)
      return
    }

    if (opts.mode === 'claude') {
      console.log(`---
name: ${name}
description: ${pkg.description}
---`)
      console.log()
      console.log(TEXT)
      return
    }

    if (opts.mode === 'hermes') {
      console.log(`---
name: ${name}
description: ${pkg.description}
version: ${pkg.version}
author: ${pkg.author}
license: ${pkg.license}
metadata:
  hermes:
    tags: [${pkg.keywords.join(', ')}]
---`)
      console.log()
      console.log(TEXT)
      return
    }
  },
})
