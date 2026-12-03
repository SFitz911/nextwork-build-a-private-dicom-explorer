// My addition: Vite 8 externalizes Node built-ins, and a Cornerstone dependency
// (xmlbuilder2) extends events.EventEmitter, which stopped initialization. Aliasing the browser
// `events` package fixes that.
// Workers are emitted as ES modules.
import { defineConfig } from "vite";
export default defineConfig({
  resolve: { alias: { events: "events/" } },
  worker: { format: "es" },
});
