const { createPreviewShell } = require('@river-poker-lab/platform');
const { createApp } = require('../server');
const { memoryPracticeProgress } = require('../practice/progress');
const { memoryRangeBook } = require('../ranges/book');
const { memoryPracticeSpots } = require('../practice/spotStore');

// Real calculations with an ephemeral identity; saving and account actions are blocked.
function createPreviewApp(env = process.env) {
  return createPreviewShell({
    env,
    permit(req) {
      const localJob = req.path === '/api/river-jobs' && ['POST','GET'].includes(req.method) || /^\/api\/river-jobs\/[a-zA-Z0-9-]+$/.test(req.path) && ['GET','DELETE'].includes(req.method);
      const rangeBook = /^\/api\/range-book(?:\/(?:6max|9max)\/[a-z0-9]+(?:-\d{2,3})?)?$/.test(req.path) && ['GET','PUT','DELETE'].includes(req.method);
      const practice = req.method === 'POST' && /^\/api\/practice\/spots(?:\/[0-9a-f-]{36}\/answer)?$/.test(req.path);
      const preflop = req.method === 'GET' && /^\/api\/(?:preflop-charts(?:\/[a-z0-9-]+)?|push-fold\/library(?:-three)?)$/.test(req.path);
      const permitted = rangeBook || preflop || localJob || practice || req.method === 'GET' && ['/api/auth/me','/api/auth/config','/api/capabilities','/api/spots','/api/practice/progress'].includes(req.path) ||
        req.method === 'POST' && ['/api/calculate','/api/icm','/api/push-fold','/api/multiway','/api/push-fold/solve','/api/push-fold/nash','/api/push-fold/three','/api/analyze-decision','/api/ranges/preview','/api/river-tree','/api/river-solve','/api/tournament-tree','/api/tournament-tree/solve'].includes(req.path);
      return permitted && !(req.path === '/api/calculate' && req.body?.saveSpot !== undefined && req.body.saveSpot !== false);
    },
    build: (auth) => {
      const router = require('express').Router();
      router.get('/api/spots', (req, res) => res.json({ success: true, spots: [], preview: true }));
      router.use(createApp({ practiceProgress: memoryPracticeProgress(), practiceSpots: memoryPracticeSpots(), rangeBook: memoryRangeBook(), auth }));
      return router;
    },
  });
}
module.exports = { createPreviewApp };
