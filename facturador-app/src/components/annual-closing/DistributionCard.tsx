
import { splitAmongPartners } from '@/lib/utility-calc';

const currencyFormatter = new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
});
function formatMoney(amount: number) {
    return currencyFormatter.format(amount);
}

interface DistributionCardProps {
    year: number;
    totalToPartners: number;
    totalToCompany: number;
    onRecord: () => void;
}

export function DistributionCard({
    year,
    totalToPartners,
    totalToCompany,
    onRecord
}: DistributionCardProps) {

    const partners = splitAmongPartners(totalToPartners);

    return (
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 mb-6">Resultado Final</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-6 mb-8">
                {/* Partner Side */}
                <div className="bg-green-50 rounded-2xl p-6 border border-green-100 text-center">
                    <p className="text-green-800 font-medium text-sm uppercase tracking-wide mb-2">A Repartir (Socios)</p>
                    <p className="text-3xl font-bold text-green-700 mb-4">{formatMoney(totalToPartners)}</p>

                    <dl className="border-t border-green-200 pt-3 space-y-2 text-sm">
                        {partners.map((partner) => (
                            <div key={partner.name} className="flex flex-wrap justify-between gap-x-2">
                                <dt className="text-green-700">{partner.name} ({partner.percent}%)</dt>
                                <dd className="font-bold text-green-800">{formatMoney(partner.amount)}</dd>
                            </div>
                        ))}
                    </dl>
                </div>

                {/* Company Side */}
                <div className="bg-blue-50 rounded-2xl p-6 border border-blue-100 text-center flex flex-col justify-center">
                    <p className="text-blue-800 font-medium text-sm uppercase tracking-wide mb-2">Para la Empresa (Reinversión)</p>
                    <p className="text-3xl font-bold text-blue-700">{formatMoney(totalToCompany)}</p>
                    <p className="text-xs text-blue-600 mt-2">Acumulado para crecimiento en {year + 1}</p>
                </div>
            </div>

            <button
                onClick={onRecord}
                className="w-full flex items-center justify-center rounded-xl bg-gray-900 px-4 py-4 text-base font-semibold text-white transition-all hover:bg-gray-800 active:scale-[0.98]"
            >
                Registrar Retiro de Utilidades
            </button>
            <p className="mt-2 text-center text-xs text-gray-400">
                Esto generará un registro negativo en la caja para iniciar el {year + 1} limpio.
            </p>
        </div>
    );
}
