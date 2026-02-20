const multer = require("multer");
const path = require("path");
const { User, Company } = require("../models");
const { apiResponse } = require("../utils/");
const { mkdirp } = require("mkdirp");

const isUserExists = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return apiResponse(res, 400, false, "User not found");
    }

    req.destPath = "../public/images/users";
    req.fileName = `profile-user-${user.id}`;
    next();
  } catch (error) {
    return apiResponse(
      res,
      500,
      false,
      error?.message ?? "Something went wrong",
      null
    );
  }
};

const isCompanyExists = async (req, res, next) => {
  try {
    const company = await Company.findByPk(req.query.id);
    if (!company) {
      return apiResponse(res, 400, false, "Company not found");
    }

    req.destPath = `../public/images/companies/company-${req.query.id}`;
    req.fileName = `company-media-${Date.now()}`;
    req.company = company;
    next();
  } catch (error) {
    return apiResponse(
      res,
      500,
      false,
      error?.message ?? "Something went wrong",
      null
    );
  }
};
const createDirectory = (destPath) => {
  // eslint-disable-next-line no-undef
  const dest = path.resolve(__dirname, destPath);
  mkdirp.sync(dest);
  return dest;
};

const createMulterStorage = () => {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const dest = createDirectory(req.destPath);
      cb(null, dest);
    },
    filename: (req, file, cb) => {
      let count = req?.files?.length;
      let ext = file.mimetype.split("/")[1];
      let name = count
        ? `${req.fileName}-${count}.${ext}`
        : `${req.fileName}.${ext}`;
      cb(null, name);
    },
  });
  return storage;
};
const uploadProfilePictureMiddleware = () => {
  const storage = createMulterStorage();
  const upload = multer({
    storage,
  });
  return upload.single("picture");
};

const uploadCompanyMediaMiddleware = () => {
  const storage = createMulterStorage();
  const upload = multer({
    storage,
  });
  return upload.array("media");
};

module.exports = {
  uploadProfilePictureMiddleware,
  uploadCompanyMediaMiddleware,
  isUserExists,
  isCompanyExists,
};
