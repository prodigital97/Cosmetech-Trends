import { runBlogPipeline } from "./pipeline/blog";

runBlogPipeline().catch((err) => {
  console.error("Blog pipeline failed:", err);
  process.exit(1);
});
