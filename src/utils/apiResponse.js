const response = (res, statusCode, status, message, data) => {
  let formattedMessage = "Something went wrong";
  if (message && typeof message === "string" && message.length > 0) {
    formattedMessage = message.charAt(0).toUpperCase() + message.slice(1);
  }

  return res.status(statusCode).json({
    status,
    message: formattedMessage,
    data: data || null,
  });
};

module.exports = response;
