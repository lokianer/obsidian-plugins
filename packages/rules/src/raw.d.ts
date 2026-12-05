// `import text from './x.json?raw'`: the file's text (bundled by esbuild.config.mjs, read by Vitest).
declare module '*?raw' {
  const text: string;
  export default text;
}
