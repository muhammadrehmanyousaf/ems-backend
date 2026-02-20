const expressLoader = require("./express");
const routeLoader = require("./routes");

module.exports = async (expressApp) => {
  await expressLoader(expressApp);
  console.log("Express Initialized");

  await routeLoader(expressApp);
  console.log("Route Initialized");
};
