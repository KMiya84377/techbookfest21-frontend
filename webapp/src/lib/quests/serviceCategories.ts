import { LEARNING_TOPICS, type LearningTopic } from "../userSettings/model";

export const SERVICE_CATEGORIES = [
  ...LEARNING_TOPICS,
  { id: "other", label: "その他・未分類" },
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number]["id"];

// RSS由来のスラッグと、エージェントが保存したサービス名を同じ表記にそろえる。
const serviceNames: Record<LearningTopic, string[]> = {
  ai_ml: ["bedrock", "agentcore", "sagemaker", "q developer", "q business", "nova", "strands agents", "transcribe", "textract", "comprehend", "rekognition", "polly", "translate", "kendra"],
  compute: ["ec2", "lightsail", "batch", "parallelcluster", "elastic beanstalk", "outposts", "lambda"],
  containers: ["ecs", "eks", "ecr", "fargate", "app runner", "elastic container service", "elastic kubernetes service", "elastic container registry"],
  database: ["dynamodb", "rds", "aurora", "elasticache", "documentdb", "neptune", "memorydb", "timestream", "keyspaces"],
  networking: ["cloudfront", "vpc", "route 53", "elastic load balancing", "global accelerator", "direct connect", "transit gateway", "privatelink", "api gateway"],
  security: ["iam", "cognito", "waf", "shield", "kms", "guardduty", "inspector", "security hub", "secrets manager", "macie", "verified permissions"],
  storage: ["s3", "ebs", "efs", "fsx", "storage gateway", "backup", "elastic block store", "elastic file system", "simple storage service"],
  serverless: ["lambda", "api gateway", "step functions", "eventbridge", "sqs", "sns", "dynamodb", "fargate", "simple queue service", "simple notification service"],
};

const normalize = (name: string) =>
  name.trim().toLowerCase().replace(/^(amazon|aws)[\s_-]+/, "").replace(/[^a-z0-9]/g, "");

const categoriesByService = new Map<string, LearningTopic[]>();
for (const { id } of LEARNING_TOPICS) {
  for (const service of serviceNames[id]) {
    const key = normalize(service);
    categoriesByService.set(key, [...(categoriesByService.get(key) ?? []), id]);
  }
}
categoriesByService.set("bedrockagentcore", ["ai_ml"]);
categoriesByService.set("sagemakerai", ["ai_ml"]);
categoriesByService.set("s3glacier", ["storage"]);

export function getServiceCategories(services: string[]): ServiceCategory[] {
  const categories = new Set(services.flatMap((service) =>
    categoriesByService.get(normalize(service)) ?? [],
  ));
  return categories.size === 0 ? ["other"] : [...categories];
}
