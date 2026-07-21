import ts from 'typescript'
import path from 'node:path'

const root = process.cwd()
const cfgPath = path.join(root, 'tsconfig.app.json')
const raw = ts.readConfigFile(cfgPath, ts.sys.readFile)
// force baseUrl for path mapping + keep env
const config = {
  ...raw.config,
  compilerOptions: {
    ...raw.config.compilerOptions,
    baseUrl: '.',
    ignoreDeprecations: '6.0',
  },
  include: ['src/env.d.ts', 'src/**/*.ts', 'src/**/*.tsx'],
}
const parsed = ts.parseJsonConfigFileContent(config, ts.sys, root, undefined, cfgPath)
console.log('file count', parsed.fileNames.length)
console.log('has vue files', parsed.fileNames.some((f) => f.endsWith('.vue')))
console.log('has env', parsed.fileNames.some((f) => f.includes('env.d.ts')))
console.log('has router', parsed.fileNames.some((f) => f.includes('router')))

const program = ts.createProgram({ rootNames: parsed.fileNames, options: parsed.options })
const routerDiags = ts
  .getPreEmitDiagnostics(program)
  .filter((d) => d.file?.fileName.replace(/\\/g, '/').includes('/router/') && d.code === 2307)
console.log('router 2307', routerDiags.length)

// resolve with host
const host = ts.createCompilerHost(parsed.options)
const resolved = ts.resolveModuleName(
  '@/views/HomeView.vue',
  path.join(root, 'src/router/index.ts'),
  parsed.options,
  host,
)
console.log('resolved', resolved.resolvedModule)

// Check symbols for ambient
const checker = program.getTypeChecker()
const source = program.getSourceFile(path.join(root, 'src/router/index.ts')) ||
  program.getSourceFile('src/router/index.ts')
if (source) {
  // find first import
  let found = false
  ts.forEachChild(source, (node) => {
    if (found) return
    if (ts.isImportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (node.moduleSpecifier.text.includes('.vue')) {
        const sym = checker.getSymbolAtLocation(node.moduleSpecifier)
        console.log('import', node.moduleSpecifier.text, 'symbol', sym?.escapedName, 'flags', sym?.flags)
        found = true
      }
    }
  })
}