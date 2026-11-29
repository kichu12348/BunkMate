const workerName = process.env.BUNKMATE_WORKER_NAME ?? 'bunkmate-pwa'

export default {
  worker: {
    name: workerName,
    entrypoint: './src/worker.ts',
    // Keep the compatibility date within the version supported by local workerd.
    compatibilityDate: '2026-11-10',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: true,
    observability: {
      enabled: true,
      headSamplingRate: 0.1,
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
    env: {
      SESSIONS: {
        type: 'd1',
        id: process.env.BUNKMATE_D1_ID ?? '00000000-0000-4000-8000-000000000001',
        name: workerName + '-sessions',
      },
      BUNKMATE_API_URL: { type: 'secret' },
      BUNKMATE_SESSION_KEY: { type: 'secret' },
      BUNKMATE_FORUM_URL: { type: 'secret' },
      BUNKMATE_KTU_URL: { type: 'secret' },
      BUNKMATE_KLIPY_KEY: { type: 'secret' },
      BUNKMATE_KLIPY_URL: { type: 'secret' },
      BUNKMATE_SEATING_ADMINS: { type: 'secret' },
      BUNKMATE_HF_TOKEN: { type: 'secret' },
      BUNKMATE_OCR_SPACE_URL: { type: 'secret' },
    },
  },
}
