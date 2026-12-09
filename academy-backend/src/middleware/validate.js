const HttpError = require('../utils/HttpError');

// validate(schemaZod, 'body' | 'query' | 'params')
module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      campo: i.path.join('.') || source,
      messaggio: i.message,
    }));
    return next(new HttpError(400, 'Dati non validi', details));
  }
  req[source] = result.data;
  next();
};
