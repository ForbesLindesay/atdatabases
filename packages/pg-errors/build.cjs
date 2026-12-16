const fs = require('fs');
const errorCodes = require('pg-error-constants');

// Format with the repo's oxfmt config, so the file matches `node --run format`
async function formatResult(src, filename) {
  const {format} = await import('oxfmt');
  const {default: options} = await import('../../oxfmt.config.mts');
  const {code, errors} = await format(filename, src, options);
  if (errors.length) throw new Error(JSON.stringify(errors));
  return code;
}
(async () => {
  const result = [];
  result.push(`/* oxlint-disable no-redeclare */`);
  result.push(`const SQLErrorCode = {`);
  Object.keys(errorCodes).forEach((name) => {
    result.push(`  ${name}: ${JSON.stringify(errorCodes[name])},`);
  });
  result.push(`} as const;`);
  result.push(``);
  result.push(`type SQLErrorCode = typeof SQLErrorCode[keyof typeof SQLErrorCode];`);
  result.push(``);
  result.push(`export default SQLErrorCode;`);
  result.push(``);
  result.push(`export type SQLErrorCodeName = keyof typeof SQLErrorCode;`);
  result.push(``);
  const src = await formatResult(
    result.join('\n') + '\n',
    __dirname + '/src/SQLErrorCode.ts',
  );
  fs.writeFileSync(__dirname + '/src/SQLErrorCode.ts', src);
})().catch((ex) => {
  console.error(ex.message);
  process.exit(1);
});
