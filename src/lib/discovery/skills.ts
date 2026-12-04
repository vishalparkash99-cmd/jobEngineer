/**
 * Deterministic skill extraction. This intentionally favours precision over
 * recall: false negatives are cheaper than inflating match scores.
 */
export const SKILL_DICTIONARY: string[] = [
  // languages
  "JavaScript", "TypeScript", "Python", "Java", "Go", "Golang", "Rust", "C++", "C#", "PHP",
  "Ruby", "Swift", "Kotlin", "Scala", "Elixir", "Dart", "R", "MATLAB", "Perl", "Bash",
  // frontend
  "React", "Next.js", "Vue", "Vue.js", "Nuxt", "Angular", "Svelte", "Redux", "Zustand",
  "Tailwind CSS", "HTML", "CSS", "SASS", "Webpack", "Vite", "React Native", "Flutter",
  "Framer Motion", "Storybook", "Accessibility", "Responsive Design",
  // backend
  "Node.js", "Express", "NestJS", "Fastify", "Django", "Flask", "FastAPI", "Spring Boot",
  "Rails", "Laravel", ".NET", "GraphQL", "REST", "gRPC", "WebSockets", "Microservices",
  "API Design", "RabbitMQ", "Kafka", "BullMQ", "Celery", "Redis",
  // data / db
  "PostgreSQL", "MySQL", "MongoDB", "SQLite", "SQL Server", "Oracle", "Prisma", "Drizzle",
  "SQL", "NoSQL", "Elasticsearch", "Cassandra", "DynamoDB", "Snowflake", "BigQuery",
  "Redshift", "Airflow", "dbt", "Spark", "Hadoop", "ETL", "Data Warehousing",
  // ai / ml
  "Machine Learning", "Deep Learning", "NLP", "Computer Vision", "LLM", "Generative AI",
  "Prompt Engineering", "RAG", "LangChain", "LlamaIndex", "Hugging Face", "PyTorch",
  "TensorFlow", "scikit-learn", "Pandas", "NumPy", "OpenAI", "Gemini", "Anthropic",
  "Vector Databases", "Pinecone", "Weaviate", "FAISS", "MLOps", "Fine-tuning",
  // cloud / devops
  "AWS", "Azure", "GCP", "Google Cloud", "Docker", "Kubernetes", "Terraform", "Ansible",
  "CI/CD", "GitHub Actions", "GitLab CI", "Jenkins", "Linux", "Nginx", "Serverless",
  "Lambda", "EC2", "S3", "CloudFront", "Vercel", "Netlify", "Heroku", "Cloudflare",
  "Observability", "Prometheus", "Grafana", "Datadog", "Sentry",
  // mobile / desktop
  "iOS", "Android", "Electron", "Expo",
  // testing
  "Jest", "Vitest", "Playwright", "Cypress", "Selenium", "Pytest", "JUnit", "Test Automation",
  "Unit Testing", "Integration Testing", "TDD",
  // product / design / other
  "Figma", "UI/UX", "Product Management", "Agile", "Scrum", "Jira", "Git", "GitHub",
  "System Design", "Distributed Systems", "Security", "OAuth", "JWT", "SSO",
  "Stripe", "Twilio", "Salesforce", "HubSpot", "SAP", "Excel", "Power BI", "Tableau",
  "SEO", "Google Analytics", "Content Marketing", "Copywriting", "Customer Success",
];

const LOOKUP = new Map<string, string>();
for (const skill of SKILL_DICTIONARY) {
  LOOKUP.set(skill.toLowerCase(), skill);
}

const EXTRA_ALIASES: Record<string, string> = {
  js: "JavaScript",
  ts: "TypeScript",
  "node": "Node.js",
  nodejs: "Node.js",
  "nextjs": "Next.js",
  "next js": "Next.js",
  postgres: "PostgreSQL",
  "react.js": "React",
  reactjs: "React",
  vuejs: "Vue.js",
  "vue.js": "Vue.js",
  golang: "Go",
  "gcp": "GCP",
  "google cloud platform": "GCP",
  k8s: "Kubernetes",
  "ci cd": "CI/CD",
  cicd: "CI/CD",
  "ml": "Machine Learning",
  "ai": "Generative AI",
  "llms": "LLM",
  "tailwind": "Tailwind CSS",
  "fast api": "FastAPI",
  "springboot": "Spring Boot",
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractSkills(text: string, limit = 40): string[] {
  if (!text) return [];
  const normalized = ` ${text.toLowerCase().replace(/[\n\r\t]/g, " ")} `;
  const found = new Set<string>();

  for (const [lower, canonical] of LOOKUP) {
    const pattern = new RegExp(`(^|[^a-z0-9+#.])${escapeRegex(lower)}([^a-z0-9+#.]|$)`, "i");
    if (pattern.test(normalized)) found.add(canonical);
  }
  for (const [alias, canonical] of Object.entries(EXTRA_ALIASES)) {
    const pattern = new RegExp(`(^|[^a-z0-9+#.])${escapeRegex(alias)}([^a-z0-9+#.]|$)`, "i");
    if (pattern.test(normalized)) found.add(canonical);
  }
  return Array.from(found).slice(0, limit);
}

export function canonicalSkill(skill: string): string {
  const key = skill.trim().toLowerCase();
  return LOOKUP.get(key) || EXTRA_ALIASES[key] || skill.trim();
}

export function normalizeSkillList(skills: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of skills) {
    if (!raw) continue;
    const canonical = canonicalSkill(raw);
    if (!canonical) continue;
    const key = canonical.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(canonical);
  }
  return out;
}
