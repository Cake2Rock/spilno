import type { ReactNode } from "react";
import Brand from "../../shared/ui/brand.tsx";
import LegalLinks from "../../shared/ui/legal-links.tsx";
import { PrivacyGnome, WinterGarland } from "../seasonal/winter-theme.tsx";

export default function LegalDocument({
  title,
  intro,
  sections,
  children,
  easterEgg = false,
  updatedAt = "2026-12-23",
}: {
  title: string;
  intro: string;
  sections: { id: string; title: string }[];
  children: ReactNode;
  easterEgg?: boolean;
  updatedAt?: string;
}) {
  return (
    <div className="legal-page">
      <a className="legal-skip" href="#document">
        Перейти до документа
      </a>
      <header className="legal-header">
        <a className="legal-brand" href="/" aria-label="Спільно — на головну">
          <Brand />
        </a>
        <a className="legal-back" href="/">
          До навчального простору
        </a>
        <WinterGarland />
      </header>
      <main id="document" className="legal-main">
        <div className="legal-intro">
          <p className="legal-eyebrow">СПІЛЬНО · ДЕМОНСТРАЦІЙНА ВЕРСІЯ</p>
          <h1>{title}</h1>
          <p className="legal-lead">{intro}</p>
          <p className="legal-date">
            Чинна редакція від{" "}
            <time dateTime={updatedAt}>
              {new Intl.DateTimeFormat("uk-UA", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(updatedAt + "T12:00:00Z"))}
            </time>
          </p>
        </div>
        <nav className="legal-toc" aria-label="Зміст документа">
          <p>У цьому документі</p>
          <ol>
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="legal-copy">{children}</article>
        <aside className="legal-contact">
          <h2>Є запитання?</h2>
          <p>
            Зверніться до людини, яка запустила цю копію «Спільно». Додайте посилання на відповідний
            запис, щоб його було легше знайти. Паролі й коди доступу залиште в себе.
          </p>
        </aside>
        {easterEgg && <PrivacyGnome />}
      </main>
      <footer className="legal-footer">
        <span>спільно. — навчальний простір групи</span>
        <LegalLinks />
      </footer>
    </div>
  );
}
