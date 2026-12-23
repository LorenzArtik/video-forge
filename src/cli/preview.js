'use strict';

const { loadProject } = require('../project/loader');
const { startPreview } = require('../preview/server');

async function preview(args, flags) {
  const dir = args[0] || process.cwd();
  const project = loadProject(dir, flags.config);
  const port = flags.port ? parseInt(flags.port) : 3333;

  if (project.settings.engine === 'live') {
    const { previewLive } = require('../live/preview');
    await previewLive(project, { port });
    return;
  }

  await startPreview(project, { port });
}

module.exports = preview;
