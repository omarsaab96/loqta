import { app } from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./database/mongoose.js";

await connectDatabase();

app.listen(env.PORT, () => {
  console.log(`Loqta API listening on ${env.PORT}`);
});
