import Link from "next/link";
import Image from "next/image";
import integrations from "../../config/json_conf/integrations.json";
import { SiteHeader } from "../site-header";

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
      <path d="M4.5 10h11m-4.5-4.5L15.5 10 11 14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const metadata = {
  title: "Ecosystem Integrations | Cordy Minikit",
  description: "Projects and infrastructure connected to Cordy Minikit.",
};

export default function IntegrationsPage() {
  return (
    <main className="site-shell integrations-page">
      <SiteHeader />

      <section className="integrations-section integrations-directory" aria-labelledby="integrations-title">
        <div className="section-kicker"><span /> ECOSYSTEM CONNECTIONS</div>
        <h1 id="integrations-title">Projects we<br /><span>build with.</span></h1>
        <p className="integrations-directory-lead">Tools and teams connected to the Cordy Minikit ecosystem.</p>
        <div className="integrations-grid">
          {integrations.map((integration, index) => (
            <article className="integration-card" key={`${integration.name}-${index}`}>
              <div className="integration-card-topline">
                <span className="integration-logo-wrap">
                  <Image src={integration.logo} alt={`${integration.name} logo`} width={42} height={42} unoptimized />
                </span>
                <span className="integration-category">{integration.category}</span>
              </div>
              <h2>{integration.name}</h2>
              <a className="integration-version" href={integration.tags} target="_blank" rel="noreferrer">{integration.versionLabel} {integration.version} <ArrowIcon /></a>
              <p>{integration.description}</p>
              <div className="integration-links">
                <a href={integration.website} target="_blank" rel="noreferrer">Project site <ArrowIcon /></a>
                <a href={integration.docs} target="_blank" rel="noreferrer">Documentation <ArrowIcon /></a>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
