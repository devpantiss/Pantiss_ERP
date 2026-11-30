import { financeAreas } from "../features/finance/data";
import { skillCenters } from "../features/monitoring-evaluation/skillProjectData";

export const projects = financeAreas.flatMap(area => area.projects);
export function projectCenters(projectId: string) {
  const project = projects.find(item => item.id === projectId);
  if (!project) return [];
  return projectId === "FIN-SKI-01" ? skillCenters.map(center => ({ id: center.id, name: center.name })) : [{ id: `${projectId}:office`, name: `${project.location} · Project office` }];
}
