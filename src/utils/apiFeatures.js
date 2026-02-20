const { Op } = require("sequelize");

class APIFeatures {
  constructor(model, queryString) {
    this.model = model;
    this.queryString = queryString;
    this.limit = 10;
    this.page = 1;
    this.offset = 0;
    this.sortOrder = "DESC";
    this.sortBy = "createdAt";
    this.fields = [];
    this.include = [];
    this.whereObject = null;
    this.order = [];
  }

  async query() {
    return this.model.findAll({
      where: this.whereObject ? this.whereObject : undefined,

      limit: this.limit,
      offset: this.offset,
      order: this.order.length ? this.order : [[this.sortBy, this.sortOrder]],
      attributes: this.fields.length > 0 ? this.fields : undefined,
      include: this.include ? this.include : [],
    });
  }

  async queryFindAndCount() {
    const hasIncludes = Array.isArray(this.include) && this.include.length > 0;
    return this.model.findAndCountAll({
      where: this.whereObject ? this.whereObject : undefined,
      limit: this.limit,
      offset: this.offset,
      order: this.order.length ? this.order : [[this.sortBy, this.sortOrder]],
      attributes: this.fields.length > 0 ? this.fields : undefined,
      include: this.include ? this.include : [],
      distinct: hasIncludes ? true : undefined,
      col: hasIncludes ? this.model.primaryKeyAttribute || "id" : undefined,
      subQuery: hasIncludes ? false : undefined,
    });
  }

  sort() {
    const queryObj = { ...this.queryString };
    this.sortOrder = queryObj.sortOrder || "DESC";
    this.sortBy = queryObj.sortBy || "createdAt";

    return this;
  }

  setOrder(order) {
    this.order = order;
    return this;
  }

  limitFields() {
    this.fields = this.queryString.fields
      ? this.queryString.fields.split(" ").join("").split(",")
      : [];

    return this;
  }

  includeFields(include) {
    this.include = include;

    return this;
  }

  paginate() {
    const queryObj = { ...this.queryString };
    const parsedLimit = parseInt(queryObj.limit * 1) || 10;
    const parsedPage = parseInt(queryObj.page * 1) || 1;
    this.limit = parsedLimit;
    this.page = parsedPage;
    this.offset = (parsedPage - 1) * parsedLimit;

    return this;
  }

  where(whereObject) {
    this.whereObject = whereObject;

    return this;
  }

  searchLike(fields = [], queryParamKey = "search") {
    const term = (this.queryString?.[queryParamKey] || "").trim();
    if (!term || fields.length === 0) return this;

    const likeConditions = fields.map((field) => ({
      [field]: { [Op.iLike || Op.like]: `%${term}%` },
    }));

    if (!this.whereObject) {
      this.whereObject = { [Op.or]: likeConditions };
    } else {
      this.whereObject = {
        [Op.and]: [this.whereObject, { [Op.or]: likeConditions }],
      };
    }

    return this;
  }
}

module.exports = APIFeatures;
