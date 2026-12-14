import React from 'react';
import { Link, useParams } from 'react-router-dom';
import styles from './ProjectDetail.module.css';
import { projects } from '../data/projects';
import Treadmill from '../components/Treadmill/Treadmill';

/**
 * One layout for every project: the images drifting past on a treadmill, then a narrow
 * column of text. Everything project-specific lives in src/data/projects.ts
 * (`gallery`, `body`, `tags`, `date`, `link`).
 */
const ProjectDetail: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const project = projects.find((p) => p.id === Number(projectId));

  if (!project) {
    return (
      <article className={styles.page}>
        <div className={styles.column}>
          <Link to="/work" className={styles.back}>
            ← Work
          </Link>
          <p className={styles.text}>That project could not be found.</p>
        </div>
      </article>
    );
  }

  const gallery =
    project.gallery ??
    project.childrensBookImages ??
    (project.wip ? [project.wip] : project.image ? [project.image] : project.imageLight ? [project.imageLight] : []);
  const body = project.body ?? [project.description];
  const outbound = project.external && project.link ? project.link : null;

  return (
    <article className={styles.page}>
      {gallery.length > 0 && (
        <div className={styles.gallery}>
          <Treadmill key={project.id} items={gallery} label={project.pageTitle ?? project.title} />
        </div>
      )}

      <div className={styles.column}>
        <Link to="/work" className={styles.back}>
          ← Work
        </Link>
        <h1 className={styles.title}>{project.pageTitle ?? project.title}</h1>

        <dl className={styles.meta}>
          {project.date && (
            <>
              <dt>Year</dt>
              <dd>{project.date}</dd>
            </>
          )}
          {project.tags && project.tags.length > 0 && (
            <>
              <dt>Scope</dt>
              <dd>{project.tags.join(', ')}</dd>
            </>
          )}
          {outbound && (
            <>
              <dt>Site</dt>
              <dd>
                <a href={outbound} target="_blank" rel="noopener noreferrer">
                  {outbound.replace(/^https?:\/\/(www\.)?/, '')} ↗
                </a>
              </dd>
            </>
          )}
        </dl>

        {body.map((para, i) => (
          <p key={i} className={styles.text}>
            {para}
          </p>
        ))}
      </div>
    </article>
  );
};

export default ProjectDetail;
