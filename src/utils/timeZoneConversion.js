const moment = require("moment-timezone");
// Function to apply time zone conversion hook
const timeZoneConversion = (timeZone, records) => {
  for (let i = 0; i < records?.length; i++) {
    let date = records[i].dataValues.date;
    let parsedDate = date;
    if (timeZone) parsedDate = moment(date).tz(timeZone).format();
    records[i].dataValues.date = parsedDate;
  }
  if (!Array.isArray(records)) {
    let date = records.dataValues.date;
    let parsedDate = date;
    if (timeZone) parsedDate = moment(date).tz(timeZone).format();
    records.dataValues.date = parsedDate;
  }
  return records;
};

module.exports = timeZoneConversion;
