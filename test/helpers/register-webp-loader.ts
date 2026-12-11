import module from 'node:module';

const g = globalThis as { __sanelowWebpLoaderRegistered?: boolean };

if (!g.__sanelowWebpLoaderRegistered && typeof (module as any).registerHooks === 'function') {
  g.__sanelowWebpLoaderRegistered = true;
  (module as any).registerHooks({
    load(url: string, context: unknown, nextLoad: (u: string, c: unknown) => unknown) {
      if (url.endsWith('.webp')) {
        const filename = url.split('/').pop() || url;
        return {
          format: 'module',
          shortCircuit: true,
          source: `export default ${JSON.stringify(`/assets/__test__/${filename}`)};`,
        };
      }
      return nextLoad(url, context);
    },
  });
}
