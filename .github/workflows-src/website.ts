import createWorkflow from 'github-actions-workflow-builder';
import {github, secrets} from 'github-actions-workflow-builder/context';
import {
  eq,
  hashFiles,
  interpolate,
  neq,
} from 'github-actions-workflow-builder/expression';
import {buildCache, setup} from './test';

export default createWorkflow(({setWorkflowName, addTrigger, addJob}) => {
  setWorkflowName('Website');

  addTrigger('push', {branches: ['master']});
  addTrigger('pull_request', {branches: ['master']});

  addJob('publish_website', ({add, run, use, when}) => {
    add(setup());

    add(buildCache());

    run('node --run build');

    use('Enable NextJS Cache', 'actions/cache@v4', {
      with: {
        path: ['packages/website/.next/cache'].join('\n'),
        key: interpolate`next-${hashFiles('package-lock.json')}`,
        'restore-keys': [`next-`].join('\n'),
      },
    });

    run('node --run build', {workingDirectory: 'packages/website'});

    run(`npm install netlify-cli@17.10.1 -g`);
    const netlifyDeploy = [
      `netlify deploy`,
      `--cwd .`,
      `--filter @databases/website`,
      `--dir packages/website/out`,
      `--site ${secrets.NETLIFY_SITE_ID}`,
      `--auth ${secrets.NETLIFY_AUTH_TOKEN}`,
    ].join(' ');
    when(eq(github.event_name, `push`), () => {
      run(netlifyDeploy + ` --prod`);
    });
    when(neq(github.event_name, `push`), () => {
      run(netlifyDeploy);
    });
  });
});
