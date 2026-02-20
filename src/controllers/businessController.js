const moment = require("moment");
const { apiResponse } = require("../utils");
const bcrypt = require("bcryptjs");

const {
  User,
  UserRoleMap,
  Role,
  Business,
  Package,
  Menu,
  Favorite,
  Booking,
  BookingDetails,
} = require("../models");
const { Op } = require("sequelize");

const db = require("../models");
const sequelize = db.sequelize;

// Helper: get availability for a business
const getBusinessAvailability = async (businessId, daysAhead = 30) => {
  const startDate = moment().format("YYYY-MM-DD");
  const endDate = moment().add(daysAhead, "days").format("YYYY-MM-DD");
  const defaultTimeSlots = ["09:00", "14:00", "18:00"];

  const existingBookingDetails = await BookingDetails.findAll({
    where: { businessId },
    include: [
      {
        model: Booking,
        as: "booking",
        where: {
          bookingDate: { [Op.between]: [startDate, endDate] },
          status: { [Op.ne]: "Cancelled" },
        },
        attributes: ["id", "bookingDate", "bookingTime", "status"],
        required: true,
      },
    ],
    attributes: ["id", "businessId"],
  });

  const availability = [];
  for (let i = 0; i < daysAhead; i++) {
    const currentDate = moment().add(i, "days").format("YYYY-MM-DD");
    const dayBookingDetails = existingBookingDetails.filter(
      (detail) =>
        moment(detail.booking.bookingDate).format("YYYY-MM-DD") === currentDate
    );

    const uniqueBookedSlots = [
      ...new Set(dayBookingDetails.map((d) => d.booking.bookingTime)),
    ];
    const availableSlots = defaultTimeSlots.filter(
      (slot) => !uniqueBookedSlots.includes(slot)
    );

    availability.push({
      date: currentDate,
      isAvailable: availableSlots.length > 0,
      availableSlots,
      bookedSlots: uniqueBookedSlots,
      totalSlots: defaultTimeSlots.length,
      availableCount: availableSlots.length,
    });
  }

  return {
    businessId,
    availabilityPeriod: { startDate, endDate, daysAhead },
    timeSlots: defaultTimeSlots,
    availability,
  };
};

// Helper: parse pagination params
const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

// Helper: build pagination meta
const paginationMeta = (total, page, limit) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

// Vendor attributes to select (avoid SELECT *)
const VENDOR_LIST_ATTRS = ["id", "fullName", "email", "phoneNumber", "vendorType", "city", "subArea", "brandLogo", "isVendor"];
const VENDOR_DETAIL_ATTRS = [...VENDOR_LIST_ATTRS, "bookingEmail", "website", "officeAddress", "officeGoogleLink", "socialLinks", "primaryContactNumber", "secondaryContactNumber"];

// Create business with vendor
const createBusinessWithVendor = async (req, res) => {
  const hashedPassword = await bcrypt.hash(req.body.password, 10);
  const userPayload = {
    fullName: req.body.fullName,
    email: req.body.email,
    phoneNumber: req.body.phoneNumber,
    password: hashedPassword,
    bookingEmail: req.body.bookingEmail,
    website: req.body.website,
    officeAddress: req.body.officeAddress,
    officeGoogleLink: req.body.officeGoogleLink,
    brandLogo: req.body.brandLogo,
    socialLinks: req.body.socialLinks,
    city: req.body.city,
    subArea: req.body.subArea,
    primaryContactNumber: req.body.primaryContactNumber,
    secondaryContactNumber: req.body.secondaryContactNumber,
    vendorType: req.body.vendorType,
    isVendor: req.body.isVendor || true,
    roleIds: req.body.roleIds,
    // TODO: Re-enable approval flow later — set back to false
    reviewProfile: true,
    active: true,
  };

  const businessPayload = {
    name: req.body.name,
    city: req.body.city,
    subArea: req.body.subArea,
    staff: req.body.staff,
    minimumPrice: req.body.minimumPrice,
    description: req.body.description,
    additionalInfo: req.body.additionalInfo,
    downPaymentType: req.body.downPaymentType,
    downPayment: req.body.downPayment,
    covidComplaint: req.body.covidComplaint,
    cancelationPolicy: req.body.cancelationPolicy,
    starterPrice: req.body.starterPrice,
    services: req.body.services,
    images: req.body.images,
    subBusinessType: req.body.subBusinessType,
    cityCovered: req.body.cityCovered,
    travelToClientHome: req.body.travelToClientHome,
    serviceProvided: req.body.serviceProvided,
    expertise: req.body.expertise,
    packages: req.body.packages,
    amenities: req.body.amenities,
    maxCapacity: req.body.maxCapacity,
    minCapacity: req.body.minCapacity,
    catering: req.body.catering,
    parking: req.body.parking,
    carParkingCapacity: req.body.carParkingCapacity,
    sellMehndi: req.body.sellMehndi,
    hasTeam: req.body.hasTeam,
    instruction: req.body.instruction,
    provideDecorationItem: req.body.provideDecorationItem,
    provideFoodTesting: req.body.provideFoodTesting,
    provideSoundSystem: req.body.provideSoundSystem,
    provideSeatingArrangement: req.body.provideSeatingArrangement,
    provideWaiter: req.body.provideWaiter,
    providePlate: req.body.providePlate,
  };

  const existingUser = await User.findOne({
    where: { email: userPayload.email },
  });
  if (existingUser) {
    return apiResponse(res, 400, false, "User already exists", null);
  }

  const transaction = await sequelize.transaction();

  try {
    const newUser = await User.create(userPayload, { transaction });
    for (let i = 0; i < userPayload.roleIds?.length; i++) {
      let roleId = userPayload.roleIds[i];

      let role = await Role.findOne({
        where: { id: roleId, name: { [Op.ne]: "super admin" } },
      });

      if (!role) {
        await transaction.rollback();
        return apiResponse(res, 400, false, "Invalid group id", null);
      }

      await UserRoleMap.create(
        {
          userId: newUser.id,
          roleId,
          type: newUser.isVendor === true ? "vendor" : "user",
        },
        { transaction }
      );
    }

    businessPayload.userId = newUser.id;
    // Remove packages from businessPayload — they go into the separate Package table
    const packagesData = businessPayload.packages;
    delete businessPayload.packages;

    const newBusiness = await Business.create(businessPayload, { transaction });

    // Create Package records if provided
    if (Array.isArray(packagesData) && packagesData.length > 0) {
      const packageRecords = packagesData
        .filter(pkg => pkg && pkg.name && pkg.price)
        .map(pkg => {
          // Frontend sends "services" (string), model stores "features" (array)
          let features = [];
          if (Array.isArray(pkg.features)) {
            features = pkg.features;
          } else if (typeof pkg.services === 'string' && pkg.services.trim()) {
            features = pkg.services.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
          } else if (typeof pkg.features === 'string' && pkg.features.trim()) {
            features = pkg.features.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
          }
          return {
            businessId: newBusiness.id,
            name: pkg.name,
            price: parseFloat(pkg.price) || 0,
            features,
          };
        });
      if (packageRecords.length > 0) {
        await Package.bulkCreate(packageRecords, { transaction });
      }
    }

    await transaction.commit();
    return apiResponse(
      res,
      201,
      true,
      "Thank you for partnering with event planner. We will review your profile",
      { user: newUser, business: newBusiness }
    );
  } catch (error) {
    await transaction.rollback();
    return apiResponse(res, 500, false, "Onboarding failed", null);
  }
};

// Create business for existing user
const createBusiness = async (req, res) => {
  const businessPayload = {
    userId: req.user.id,
    name: req.body.name,
    city: req.body.city,
    subArea: req.body.subArea,
    staff: req.body.staff,
    minimumPrice: req.body.minimumPrice,
    description: req.body.description,
    additionalInfo: req.body.additionalInfo,
    downPaymentType: req.body.downPaymentType,
    downPayment: req.body.downPayment,
    covidComplaint: req.body.covidComplaint,
    cancelationPolicy: req.body.cancelationPolicy,
    starterPrice: req.body.starterPrice,
    services: req.body.services,
    images: req.body.images,
    subBusinessType: req.body.subBusinessType,
    cityCovered: req.body.cityCovered,
    travelToClientHome: req.body.travelToClientHome,
    serviceProvided: req.body.serviceProvided,
    expertise: req.body.expertise,
    packages: req.body.packages,
    amenities: req.body.amenities,
    maxCapacity: req.body.maxCapacity,
    minCapacity: req.body.minCapacity,
    catering: req.body.catering,
    parking: req.body.parking,
    carParkingCapacity: req.body.carParkingCapacity,
    sellMehndi: req.body.sellMehndi,
    hasTeam: req.body.hasTeam,
    instruction: req.body.instruction,
    provideDecorationItem: req.body.provideDecorationItem,
    provideFoodTesting: req.body.provideFoodTesting,
    provideSoundSystem: req.body.provideSoundSystem,
    provideSeatingArrangement: req.body.provideSeatingArrangement,
    provideWaiter: req.body.provideWaiter,
    providePlate: req.body.providePlate,
  };

  if (!businessPayload.userId) {
    return apiResponse(res, 400, false, "User ID is required", null);
  }

  // Remove packages from businessPayload — they go into the separate Package table
  const packagesData = businessPayload.packages;
  delete businessPayload.packages;

  const transaction = await sequelize.transaction();
  try {
    const newBusiness = await Business.create(businessPayload, { transaction });

    // Create Package records if provided
    if (Array.isArray(packagesData) && packagesData.length > 0) {
      const packageRecords = packagesData
        .filter(pkg => pkg && pkg.name && pkg.price)
        .map(pkg => {
          // Frontend sends "services" (string), model stores "features" (array)
          let features = [];
          if (Array.isArray(pkg.features)) {
            features = pkg.features;
          } else if (typeof pkg.services === 'string' && pkg.services.trim()) {
            features = pkg.services.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
          } else if (typeof pkg.features === 'string' && pkg.features.trim()) {
            features = pkg.features.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
          }
          return {
            businessId: newBusiness.id,
            name: pkg.name,
            price: parseFloat(pkg.price) || 0,
            features,
          };
        });
      if (packageRecords.length > 0) {
        await Package.bulkCreate(packageRecords, { transaction });
      }
    }

    await transaction.commit();
    return apiResponse(res, 201, true, "Your Business created successfully", {
      business: newBusiness,
    });
  } catch (error) {
    await transaction.rollback();
    return apiResponse(res, 500, false, "Onboarding failed", null);
  }
};

// Get all businesses with pagination
const getBusinesses = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { includeAvailability = "false", daysAhead = 7 } = req.query;
    const { page, limit, offset } = parsePagination(req.query);

    const { count, rows: businesses } = await Business.findAndCountAll({
      include: [
        {
          model: User,
          as: "vendor",
          where: { reviewProfile: true },
          attributes: VENDOR_LIST_ATTRS,
        },
        {
          model: Package,
          as: "packages",
          required: false,
          attributes: ["id", "name", "price", "features"],
        },
        {
          model: Menu,
          as: "menus",
          required: false,
          attributes: ["id", "title", "price"],
        },
        ...(userId
          ? [{
              model: Favorite,
              as: "favorites",
              where: { userId },
              required: false,
              attributes: ["id"],
            }]
          : []),
      ],
      limit,
      offset,
      distinct: true,
      order: [["createdAt", "DESC"]],
    });

    const businessesWithDetails = await Promise.all(
      businesses.map(async (business) => {
        const businessData = business.toJSON();

        businessData.isFavorite = userId
          ? (businessData.favorites && businessData.favorites.length > 0)
          : false;
        delete businessData.favorites;

        if (includeAvailability === "true") {
          const availability = await getBusinessAvailability(
            business.id,
            parseInt(daysAhead)
          );
          const availableDays = availability.availability.filter(
            (day) => day.isAvailable
          ).length;
          businessData.availabilitySummary = {
            totalDaysChecked: availability.availability.length,
            availableDays,
            bookedDays: availability.availability.length - availableDays,
            availabilityPercentage: Math.round(
              (availableDays / availability.availability.length) * 100
            ),
            nextAvailableDate:
              availability.availability.find((day) => day.isAvailable)?.date || null,
          };
        }

        return businessData;
      })
    );

    return apiResponse(res, 200, true, `${count} businesses found`, {
      data: businessesWithDetails,
      pagination: paginationMeta(count, page, limit),
    });
  } catch (error) {
    return apiResponse(res, 400, false, "Something went wrong", error?.message || null);
  }
};

// Get businesses by user
const getUserBusinesses = async (req, res) => {
  try {
    const userId = req.user.id;
    const businesses = await Business.findAll({
      where: { userId },
      include: [
        {
          model: User,
          as: "vendor",
          attributes: VENDOR_LIST_ATTRS,
        },
        {
          model: Package,
          as: "packages",
          required: false,
        },
        {
          model: Menu,
          as: "menus",
          required: false,
        },
      ],
    });

    return apiResponse(
      res,
      200,
      true,
      `${businesses.length} businesses found for the user`,
      businesses
    );
  } catch (error) {
    return apiResponse(res, 400, false, "Something went wrong", null);
  }
};

// Get businesses by vendor type with pagination
const getBusinessesByVendorType = async (req, res) => {
  try {
    const { vendorType, includeAvailability = "false", daysAhead = 7 } = req.query;
    const userId = req.user?.id;
    const { page, limit, offset } = parsePagination(req.query);

    if (!vendorType) {
      return apiResponse(res, 404, true, "Please enter vendortype for getting businesses according to vendor", null);
    }

    const { count, rows: businesses } = await Business.findAndCountAll({
      include: [
        {
          model: User,
          as: "vendor",
          where: { vendorType, reviewProfile: true },
          attributes: VENDOR_LIST_ATTRS,
        },
        {
          model: Package,
          as: "packages",
          required: false,
          attributes: ["id", "name", "price", "features"],
        },
        {
          model: Menu,
          as: "menus",
          required: false,
          attributes: ["id", "title", "price"],
        },
        ...(userId
          ? [{
              model: Favorite,
              as: "favorites",
              where: { userId },
              required: false,
              attributes: ["id"],
            }]
          : []),
      ],
      limit,
      offset,
      distinct: true,
      order: [["createdAt", "DESC"]],
    });

    const businessesWithDetails = await Promise.all(
      businesses.map(async (business) => {
        const businessData = business.toJSON();

        businessData.isFavorite = userId
          ? (businessData.favorites && businessData.favorites.length > 0)
          : false;
        delete businessData.favorites;

        if (includeAvailability === "true") {
          const availability = await getBusinessAvailability(
            business.id,
            parseInt(daysAhead)
          );
          const availableDays = availability.availability.filter(
            (day) => day.isAvailable
          ).length;
          businessData.availabilitySummary = {
            totalDaysChecked: availability.availability.length,
            availableDays,
            bookedDays: availability.availability.length - availableDays,
            availabilityPercentage: Math.round(
              (availableDays / availability.availability.length) * 100
            ),
            nextAvailableDate:
              availability.availability.find((day) => day.isAvailable)?.date || null,
          };
        }

        return businessData;
      })
    );

    return apiResponse(res, 200, true, `${count} businesses found for vendor type ${vendorType}`, {
      data: businessesWithDetails,
      pagination: paginationMeta(count, page, limit),
    });
  } catch (error) {
    return apiResponse(res, 500, false, "Something went wrong", error?.message || null);
  }
};

// Get business by id
const getUserBusinessesById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    const { includeAvailability = "true", daysAhead = 30 } = req.query;

    const business = await Business.findOne({
      where: { id },
      include: [
        {
          model: User,
          as: "vendor",
          attributes: VENDOR_DETAIL_ATTRS,
        },
        {
          model: Package,
          as: "packages",
          required: false,
        },
        {
          model: Menu,
          as: "menus",
          required: false,
        },
        ...(userId
          ? [{
              model: Favorite,
              as: "favorites",
              where: { userId },
              required: false,
              attributes: ["id"],
            }]
          : []),
      ],
    });

    if (!business) {
      return apiResponse(res, 404, false, "Business not found", null);
    }

    const businessData = business.toJSON();

    businessData.isFavorite = userId
      ? (businessData.favorites && businessData.favorites.length > 0)
      : false;
    delete businessData.favorites;

    if (includeAvailability === "true") {
      const availability = await getBusinessAvailability(id, parseInt(daysAhead));
      businessData.availability = availability;
    }

    return apiResponse(res, 200, true, "Business found", businessData);
  } catch (error) {
    return apiResponse(res, 400, false, "Something went wrong", error?.message || null);
  }
};

// Update business - fixed N+1: single query for role check
const updateBusiness = async (req, res) => {
  try {
    const { id } = req.params;

    const business = await Business.findOne({ where: { id } });
    if (!business) {
      return apiResponse(res, 404, false, "Business not found", null);
    }

    // Single query with JOIN instead of two separate queries
    const user = await User.findOne({
      where: { id: req.user.id },
      include: [{
        model: Role,
        as: "roles",
        through: { attributes: [] },
        attributes: ["id", "name"],
      }],
    });

    const isSuperAdmin = user?.roles?.some((r) => r.name === "super admin");

    if (business.userId !== req.user.id && !isSuperAdmin) {
      return apiResponse(res, 403, false, "Unauthorized to update this business", null);
    }

    const updatePayload = {
      name: req.body.name,
      city: req.body.city,
      subArea: req.body.subArea,
      staff: req.body.staff,
      minimumPrice: req.body.minimumPrice,
      description: req.body.description,
      additionalInfo: req.body.additionalInfo,
      downPaymentType: req.body.downPaymentType,
      downPayment: req.body.downPayment,
      covidComplaint: req.body.covidComplaint,
      cancelationPolicy: req.body.cancelationPolicy,
      starterPrice: req.body.starterPrice,
      services: req.body.services,
      images: req.body.images,
      subBusinessType: req.body.subBusinessType,
      cityCovered: req.body.cityCovered,
      travelToClientHome: req.body.travelToClientHome,
      serviceProvided: req.body.serviceProvided,
      expertise: req.body.expertise,
      packages: req.body.packages,
      amenities: req.body.amenities,
      maxCapacity: req.body.maxCapacity,
      minCapacity: req.body.minCapacity,
      catering: req.body.catering,
      parking: req.body.parking,
      carParkingCapacity: req.body.carParkingCapacity,
      sellMehndi: req.body.sellMehndi,
      hasTeam: req.body.hasTeam,
      instruction: req.body.instruction,
      provideDecorationItem: req.body.provideDecorationItem,
      provideFoodTesting: req.body.provideFoodTesting,
      provideSoundSystem: req.body.provideSoundSystem,
      provideSeatingArrangement: req.body.provideSeatingArrangement,
      provideWaiter: req.body.provideWaiter,
      providePlate: req.body.providePlate,
    };

    const transaction = await sequelize.transaction();
    try {
      await Business.update(updatePayload, { where: { id }, transaction });
      await transaction.commit();
      return apiResponse(res, 200, true, "Business updated successfully", updatePayload);
    } catch (error) {
      await transaction.rollback();
      return apiResponse(res, 500, false, "Update failed", null);
    }
  } catch (error) {
    return apiResponse(res, 500, false, "Something went wrong", null);
  }
};

const uploadBusinessImages = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return apiResponse(res, 400, false, "No images uploaded", null);
    }

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    const urls = req.files.map(
      (file) => `${baseUrl}/uploads/businesses/${file.filename}`
    );

    return apiResponse(res, 200, true, `${urls.length} image(s) uploaded`, urls);
  } catch (error) {
    console.error("Error uploading images:", error);
    return apiResponse(res, 500, false, "Failed to upload images", null);
  }
};

const deleteBusiness = async (req, res) => {
  try {
    const { id } = req.params;
    const business = await Business.findByPk(id);

    if (!business) {
      return apiResponse(res, 404, false, "Business not found", null);
    }

    // Only owner or super admin can delete
    const isSuperAdmin = req.user.isSuperAdmin === true;
    if (business.userId !== req.user.id && !isSuperAdmin) {
      return apiResponse(res, 403, false, "Not authorized to delete this business", null);
    }

    // Check for active bookings
    const activeBookings = await BookingDetails.count({
      where: { businessId: id },
      include: [{
        model: Booking,
        as: "booking",
        where: { status: { [require("sequelize").Op.in]: ["Pending", "Confirmed"] } },
        attributes: [],
      }],
    });

    if (activeBookings > 0) {
      return apiResponse(res, 400, false, "Cannot delete business with active bookings", null);
    }

    // Clean up related records
    await Package.destroy({ where: { businessId: id } });
    await Menu.destroy({ where: { businessId: id } });
    if (Favorite) {
      await Favorite.destroy({ where: { businessId: id } });
    }
    await business.destroy();

    return apiResponse(res, 200, true, "Business deleted successfully", null);
  } catch (error) {
    return apiResponse(res, 500, false, error.message || "Something went wrong", null);
  }
};

module.exports = {
  createBusinessWithVendor,
  createBusiness,
  getBusinesses,
  getUserBusinesses,
  getUserBusinessesById,
  getBusinessesByVendorType,
  updateBusiness,
  uploadBusinessImages,
  deleteBusiness,
};
