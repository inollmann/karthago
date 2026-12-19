import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Props = {
  icon: LucideIcon;
  title: string;
  status: string;
  description: string;
  planned: string[];
  scaffoldLeft: string;
  scaffoldRight: string;
  children?: ReactNode;
};

export function ModuleStandby({
  icon: Icon,
  title,
  status,
  description,
  planned,
  scaffoldLeft,
  scaffoldRight,
  children,
}: Props) {
  return (
    <div className="canvas">
      <section className="panel">
        <div className="standby">
          <div className="standby-hero">
            <span className="standby-glyph">
              <Icon />
            </span>
            <div>
              <h2>{title}</h2>
              <div className="standby-status">
                <span className="standby-lamp" style={{ margin: 0, width: 8, height: 8 }} />
                {status}
              </div>
              <p className="sub" style={{ marginTop: 10, color: "var(--text-dim)", maxWidth: "var(--measure)" }}>
                {description}
              </p>
            </div>
          </div>

          <div className="scaffold">
            <div className="col">
              <span className="sk-line w-80" />
              <span className="sk-line w-60" />
              <span className="sk-line w-40" />
              <div className="ax">
                <span>{scaffoldLeft}</span>
                <span>Standby</span>
              </div>
            </div>
            <div className="col">
              <span className="sk-line w-60" />
              <span className="sk-line w-80" />
              <span className="sk-line w-40" />
              <div className="ax">
                <span>{scaffoldRight}</span>
                <span>Standby</span>
              </div>
            </div>
          </div>

          <div>
            <div className="panel-head" style={{ borderBottom: "1px solid var(--hairline)", paddingBottom: 8 }}>
              <span className="label">Geplant für diesen Loop</span>
            </div>
            <div className="list-rows">
              {planned.map((p) => (
                <div className="row-item" key={p}>
                  <span className="chip">Roadmap</span>
                  <span className="title">{p}</span>
                  <span />
                </div>
              ))}
            </div>
          </div>
        </div>
        {children}
      </section>
    </div>
  );
}
