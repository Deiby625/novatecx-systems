import { defineConfig } from 'tsup';
export default defineConfig({entry:{index:'src/index.ts',worker:'src/worker.ts',migrate:'../../packages/database/src/migrate.ts'},format:['esm'],target:'node24',platform:'node',clean:true,noExternal:['@novatecx/database','@novatecx/contracts'],sourcemap:true});
