exports.MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb+srv://corey:tW647i2QqYMBWE3@cluster0-pjpwt.mongodb.net/test?retryWrites=true&w=majority";
exports.PORT = process.env.PORT || 4000;
exports.SECRET = process.env.SECRET || "nobodyslistening";
