'use strict';

const fs = require('fs');
const path = require('path');
const init = require('./init');
const render = require('./render');
const preview = require('./preview');
const tts = require('./tts');

// Load .env file from cwd if present
function loadEnv() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

const COMMANDS = {
  init: { fn: init, desc: 'Scaffold a new Video Forge project' },
  render: { fn: render, desc: 'Render project to MP4' },
  preview: { fn: preview, desc: 'Preview project in browser' },
  tts: { fn: tts, desc: 'Generate TTS audio for all scenes' },
  validate: { fn: validateCmd, desc: 'Validate project file' },
  still: { fn: stillCmd, desc: 'Render PNG stills of a scene (--scene id --time 0,cue:2,end)' },
  timings: { fn: timingsCmd, desc: 'Show scene durations and sentence cues' },
  help: { fn: showHelp, desc: 'Show this help message' }
};

function showHelp() {
  console.log('\nvforge - Video Forge CLI\n');
  console.log('Usage: vforge <command> [options]\n');
  console.log('Commands:');
  for (const [name, cmd] of Object.entries(COMMANDS)) {
    console.log(`  ${name.padEnd(12)} ${cmd.desc}`);
  }
  console.log('\nExamples:');
  console.log('  vforge init my-project');
  console.log('  vforge init --template social-reel my-project');
  console.log('  vforge tts');
  console.log('  vforge preview');
  console.log('  vforge render');
  console.log('  vforge render --preset draft');
  console.log('  vforge render --format 9:16');
  console.log('  vforge render --resolution 720p');
  console.log('  vforge render --workers 4              # render scenes in parallel');
  console.log('  vforge render --scenes intro,anatomy   # render only some scenes');
  console.log('  vforge still --scene intro --time 0,cue:2,end');
  console.log('  vforge timings --cues');
  console.log('');
}

async function validateCmd(args) {
  const { loadProject } = require('../project/loader');
  const dir = args[0] || process.cwd();
  try {
    const project = loadProject(dir);
    console.log(`[vforge] Project valid: "${project.meta?.title || 'Untitled'}"`);
    console.log(`  Scenes: ${project.scenes.length}`);
    console.log(`  Resolution: ${project.settings.resolution.width}x${project.settings.resolution.height}`);
    console.log(`  FPS: ${project.settings.fps}`);
    for (const scene of project.scenes) {
      const hasNarr = scene.narration ? 'narration' : '';
      const hasAnim = scene.animations?.length ? `${scene.animations.length} animations` : '';
      const hasCust = scene.customAnimation ? 'custom JS' : '';
      const features = [hasNarr, hasAnim, hasCust].filter(Boolean).join(', ');
      console.log(`  - ${scene.id}: ${features || 'static'}`);
    }
  } catch (e) {
    console.error(`[vforge] ${e.message}`);
    process.exit(1);
  }
}

async function stillCmd(args, flags) {
  const { loadProject } = require('../project/loader');
  const { renderStills } = require('../render/render-pipeline');
  const project = loadProject(args[0] || process.cwd(), flags.config);
  if (!flags.scene) throw new Error('Usage: vforge still --scene <id> [--time 0,1500,cue:2,end] [--out dir]');
  const times = String(flags.time || 'end').split(',');
  const { results } = await renderStills(project, String(flags.scene), times, {
    outDir: flags.out ? require('path').resolve(flags.out) : undefined,
    skipSubtitles: !!flags['no-subtitles']
  });
  for (const r of results) console.log(`[vforge] ${Math.round(r.time)}ms -> ${r.file}`);
}

async function timingsCmd(args, flags) {
  const { loadProject } = require('../project/loader');
  const { planProject } = require('../render/render-pipeline');
  const project = loadProject(args[0] || process.cwd(), flags.config);
  const tl = planProject(project);
  const fmt = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  for (const p of tl.plans) {
    console.log(`${fmt(p.startMs).padStart(6)}  ${p.scene.id.padEnd(28)} ${(p.durationMs / 1000).toFixed(1).padStart(6)}s  ${p.sentences.length} cues${p.scene._timings ? '' : ' (estimated)'}`);
    if (flags.cues) p.sentences.forEach((s, i) => console.log(`          cue:${i} ${(s.startMs / 1000).toFixed(2)}s  ${s.text.slice(0, 90)}`));
  }
  console.log(`Total ${fmt(tl.totalMs)} (${tl.totalFrames} frames)`);
}

function parseArgs(argv) {
  const args = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      args.push(argv[i]);
    }
  }
  return { args, flags };
}

async function run(argv) {
  loadEnv();
  const { args, flags } = parseArgs(argv);
  const commandName = args[0] || 'help';
  const command = COMMANDS[commandName];

  if (!command) {
    console.error(`Unknown command: ${commandName}`);
    showHelp();
    process.exit(1);
  }

  try {
    await command.fn(args.slice(1), flags);
  } catch (e) {
    console.error(`[vforge] Error: ${e.message}`);
    if (flags.verbose) console.error(e.stack);
    process.exit(1);
  }
}

module.exports = { run, parseArgs };
