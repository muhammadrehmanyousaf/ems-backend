'use strict';

const menus = [
  {
    title: "fortress mehndi menu 1",
    price: 1234.90,
    businessId: 1,
    data: {
      starters: {
        items: ["CHATKHARA COUNTER", "Gol Gappy", "Dahi Bhaly", "Chana Chat"],
        icon: "starter-icon.png"
      },
      mainCourse: {
        items: [
          "PEAS PULLAO",
          "CHICKEN QORMA",
          "HALWA PURI",
          "ALOO BHAJI",
          "LAHORI CHANEY",
          "FRESH SALAD",
          "VARIETY OF NAAN"
        ],
        icon: "main-icon.png"
      },
      drinks: {
        items: ["MINERAL WATER", "SOFT DRINKS", "GREEN TEA"],
        icon: "drink-icon.png"
      },
      desserts: {
        items: ["Gulab Jamun", "Kheer", "Ice Cream"],
        icon: "dessert-icon.png"
      }
    },
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    title: "liberty wedding menu 1",
    price: 999.99,
    businessId: 2,
    data: {
      starters: {
        items: ["Pakora", "Samosa", "Spring Roll"],
        icon: "starter-icon.png"
      },
      mainCourse: {
        items: ["Chicken Biryani", "Mutton Karahi", "Mixed Veg"],
        icon: "main-icon.png"
      },
      drinks: {
        items: ["Cola", "Water", "Mint Margarita"],
        icon: "drink-icon.png"
      },
      desserts: {
        items: ["Ras Malai", "Fruit Trifle"],
        icon: "dessert-icon.png"
      }
    },
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    title: "gulberg event menu 1",
    price: 1899.00,
    businessId: 3,
    data: {
      starters: {
        items: ["Chicken Wings", "Garlic Bread"],
        icon: "starter-icon.png"
      },
      mainCourse: {
        items: ["Pizza", "Pasta", "Fried Rice"],
        icon: "main-icon.png"
      },
      drinks: {
        items: ["Lemonade", "Water"],
        icon: "drink-icon.png"
      },
      desserts: {
        items: ["Brownies", "Cake"],
        icon: "dessert-icon.png"
      }
    },
    createdAt: new Date(),
    updatedAt: new Date()
  }
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      await queryInterface.createTable('Menus', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        title: {
          type: Sequelize.STRING
        },
        price: {
          type: Sequelize.FLOAT
        },
        data: {
          type: Sequelize.JSON
        },
        businessId: {
          type: Sequelize.INTEGER,
        }, 
        createdAt: {
          allowNull: false,
          type: Sequelize.DATE
        },
        updatedAt: {
          allowNull: false,
          type: Sequelize.DATE
        }
      });

      menus.forEach(menu => {
        menu.data = JSON.stringify(menu.data);
      });
      
      await queryInterface.bulkInsert("Menus", menus, { validate: true });

      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('Menus');
  }
};