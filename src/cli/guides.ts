import fs from 'node:fs';
import path from 'node:path';
import type { RescueGuide, RescueGuideTopic } from '../core/types.js';

export const RESCUE_GUIDES: Record<RescueGuideTopic, RescueGuide> = {
  'detached-head': {
    topic: 'detached-head',
    title: 'Detached HEAD Rescue Guide',
    summary:
      'You are viewing a specific past checkpoint directly instead of standing on a named branch. Any new commits you make here are easy to misplace if you switch branches later.',
    whySafe:
      'Giving your current checkpoint a brand-new branch name saves every commit immediately without overwriting main or teammate work.',
    neverDo: 'Do not switch away or run `git reset --hard` before saving the checkpoint onto a branch.',
    steps: [
      {
        title: 'Confirm where HEAD points right now',
        plain: 'Check that your current files and latest checkpoint are still intact.',
        command: 'git status && git log -n 3 --oneline',
      },
      {
        title: 'Create a safety branch right where you stand',
        plain: 'This attaches a permanent label to your detached checkpoint without changing any files.',
        command: 'git switch -c keptwork/detached-save',
      },
      {
        title: 'Return to main or compare changes calmly',
        plain: 'Now that your work is safely labeled on a branch, switch back to main or open a pull request.',
        command: 'git diff --stat main...keptwork/detached-save',
      },
    ],
  },
  'unfinished-merge': {
    topic: 'unfinished-merge',
    title: 'Unfinished Merge or Rebase Guide',
    summary:
      'Git paused halfway through combining two branches because the same lines changed in both places. Keptwork refuses to rewrite history automatically while this operation is active.',
    whySafe:
      'First saving a read-only snapshot protects your local edits before you decide whether to finish resolving conflicts or cancel back cleanly.',
    neverDo: 'Do not force-push, run `git clean -fd`, or delete `.git/MERGE_HEAD` manually.',
    steps: [
      {
        title: 'List which files need attention',
        plain: 'See the exact paused operation and every conflicted filename in plain view.',
        command: 'git status --short',
      },
      {
        title: 'Back up your current edits first',
        plain: 'Run Keptwork snapshot mode to freeze non-secret files without touching the active index.',
        command: 'keptwork save',
      },
      {
        title: 'Finish resolving or cancel the paused step',
        plain: 'Open each conflicted file to pick the lines you want, OR cleanly cancel back to before the merge/rebase started.',
        command: 'git merge --abort  # or: git rebase --abort',
      },
    ],
  },
  'team-conflict': {
    topic: 'team-conflict',
    title: 'Interactive Team Conflict Explanation',
    summary:
      'A merge conflict does not mean code was deleted—it means Git found two valid versions of the same spot and refused to guess which teammate should win.',
    whySafe:
      'Comparing both sides together (and keeping your changes on a separate branch until reviewed) prevents silent overwrites.',
    neverDo: 'Do not blindly accept "ours" or "theirs" for the whole file without checking what your teammate wrote.',
    steps: [
      {
        title: 'Read the three markers calmly',
        plain: 'Between `<<<<<<<` and `=======` is your branch; between `=======` and `>>>>>>>` is the incoming teammate branch.',
      },
      {
        title: 'Combine the intent, then remove the marker lines',
        plain: 'Keep the working lines from either or both sides, delete the three marker rows, and save the file.',
      },
      {
        title: 'Re-run your tests before committing the resolution',
        plain: 'Verify the merged code builds and passes tests so neither teammate feature breaks silently.',
        command: 'git diff --check && npm test',
      },
    ],
  },
};

export function listRescueGuides(): RescueGuide[] {
  return [
    RESCUE_GUIDES['detached-head'],
    RESCUE_GUIDES['unfinished-merge'],
    RESCUE_GUIDES['team-conflict'],
  ];
}

export function getRescueGuide(topic: string): RescueGuide | null {
  if (topic === 'detached-head' || topic === 'unfinished-merge' || topic === 'team-conflict') {
    return RESCUE_GUIDES[topic];
  }
  return null;
}

/**
 * Inspects `.git` read-only to detect detached HEAD or paused merge/rebase/cherry-pick/bisect
 * so Keptwork can offer the right plain-English guide automatically.
 */
export function detectActiveGuide(repoRoot: string): RescueGuide | null {
  const gitDir = path.join(repoRoot, '.git');
  if (!fs.existsSync(gitDir) || !fs.statSync(gitDir).isDirectory()) {
    return null;
  }

  const opMarkers = ['MERGE_HEAD', 'REBASE_HEAD', 'CHERRY_PICK_HEAD', 'BISECT_LOG'];
  if (opMarkers.some((name) => fs.existsSync(path.join(gitDir, name)))) {
    return RESCUE_GUIDES['unfinished-merge'];
  }

  const headFile = path.join(gitDir, 'HEAD');
  if (fs.existsSync(headFile)) {
    const content = fs.readFileSync(headFile, 'utf8').trim();
    if (content && !content.startsWith('ref: ')) {
      return RESCUE_GUIDES['detached-head'];
    }
  }

  return null;
}
