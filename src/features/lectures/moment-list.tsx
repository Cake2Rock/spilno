import { clock } from "./files";
import type { Moment } from "./moments";

type Props = {
  moments: Moment[];
  time: number;
  seek?: (seconds: number) => void;
};

export function MomentList({ moments, time, seek }: Props) {
  if (!moments.length) {
    return <p role="status">Замало чіткого тексту для відбору моментів. Перевірте розшифровку.</p>;
  }
  const current = seek ? moments.findLastIndex((m) => m.start <= time + 0.02) : -1;
  return (
    <>
      <ol className="lecture-moments">
        {moments.map(({ start, title, kind }, i) => {
          const content = (
            <>
              <time dateTime={"PT" + start + "S"}>{clock(start)}</time>
              <span>{title}</span>
            </>
          );
          return (
            <li key={start} data-kind={kind}>
              {seek ? (
                <button
                  type="button"
                  aria-current={current === i ? "time" : undefined}
                  onClick={() => seek(start)}
                >
                  {content}
                </button>
              ) : (
                <div>{content}</div>
              )}
            </li>
          );
        })}
      </ol>
      {seek && (
        <div className="lecture-controls lecture-skip">
          <button
            type="button"
            disabled={current < 0}
            onClick={() => seek(moments[current - 1]?.start ?? 0)}
          >
            {current > 0 ? "← Попередній момент" : "← На початок"}
          </button>
          <button
            type="button"
            disabled={current >= moments.length - 1}
            onClick={() => seek(moments[current + 1].start)}
          >
            Наступний момент →
          </button>
        </div>
      )}
    </>
  );
}
