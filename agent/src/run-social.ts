import { runSocialPipeline } from "./pipeline/social";

runSocialPipeline().catch((err) => {
  console.error("Social pipeline failed:", err);
  process.exit(1);
});
