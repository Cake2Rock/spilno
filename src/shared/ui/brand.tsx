export function BrandSymbol() {
  return <img className="brand-symbol" src="/favicon.svg" width={48} height={48} alt="" />;
}

export default function Brand() {
  return (
    <>
      <BrandSymbol />
      <span className="brand-name">
        спільно<span className="brand-period">.</span>
      </span>
    </>
  );
}
