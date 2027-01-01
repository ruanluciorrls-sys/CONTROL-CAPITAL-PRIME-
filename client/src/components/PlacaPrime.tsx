import { nomeDaPlaca, type Placa } from "@shared/premiacoes";

/** Modelo 3D da placa com o nome da pessoa no espaço reservado da arte. */
export default function PlacaPrime({ placa, nome }: { placa: Placa; nome: string }) {
  return (
    <div className="prime-placa-3d relative w-full [container-type:inline-size]" role="img" aria-label={`Placa ${placa.titulo}, de ${nomeDaPlaca(placa)}, em nome de ${nome}`}>
      <img src={placa.imagem} alt="" width="700" height="1000" loading="lazy" decoding="async" draggable="false" className="block h-auto w-full rounded-sm" />
      <span aria-hidden="true" className="absolute inset-x-[12%] top-[80.2%] truncate text-center text-[4cqw] font-extrabold leading-tight tracking-wide text-white">{nome}</span>
    </div>
  );
}
