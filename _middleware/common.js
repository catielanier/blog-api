const bodyParser = require("body-parser");
const cors = require("cors");

const corsOptions = {
  origin: [
    "https://blog.coreylanier.com",
    "https://coreylanier.com",
    "https://www.coreylanier.com",
  ],
};

exports.handleBodyRequestParsing = (router) => {
  router.use(bodyParser.urlencoded({ extended: true }));
  router.use(bodyParser.json());
  router.use(cors(corsOptions));
};
