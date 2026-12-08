export const fixtures = Object.freeze({
  'affidavit-3-fictional.pdf': { sha256: '0cbd758e6be44721a195d05499a161a9e36c09c221ce27f5951e30d82cc85cf8', bytes: 721 },
  'affidavit-3-fictional.png': { sha256: '617d3730e4793081b367475370046e8d8aa77527af52d97db08d0b7c81fa648c', bytes: 6501 },
});

export const fixtureFindings = Object.freeze({
  form: 'Affidavit 3 · Parenting Proceeding Affidavit',
  warnings: [
    'The fictional sample leaves the county line blank. Review the court caption on the official form and verify your court division.',
    'The fictional sample leaves the signature blank. The official instructions say not to sign until a notary public is present.',
    'These sample flags do not determine which fields apply or whether a court will accept a document.',
  ],
});
