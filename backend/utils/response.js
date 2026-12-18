/**
 * Sends a standardized API success response envelope.
 */
function sendSuccess(res, { statusCode = 200, message = 'Success', data = null, pagination } = {}) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (pagination !== undefined) {
    payload.pagination = pagination;
  }

  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
};
