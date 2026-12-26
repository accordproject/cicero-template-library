import { ITemplateModel, IPaymentRequest, IPayOut } from './generated/org.accordproject.ippayment@0.3.0';
import type { IDuration } from './generated/org.accordproject.time@0.3.0';
import { IMonetaryAmount, CurrencyCode } from './generated/org.accordproject.money@0.3.0';

function monetary(doubleValue: number, currencyCode: CurrencyCode): IMonetaryAmount {
    return {
        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
        doubleValue,
        currencyCode,
    };
}

type DurationUnit = IDuration['unit'];

const TemporalUnit = {
    seconds: 'seconds' as DurationUnit,
    minutes: 'minutes' as DurationUnit,
    hours: 'hours' as DurationUnit,
    days: 'days' as DurationUnit,
    weeks: 'weeks' as DurationUnit,
};

type IPPaymentResponse = {
    result: IPayOut;
};

// @ts-ignore TemplateLogic is injected by the runtime
class IPPaymentLogic extends TemplateLogic<ITemplateModel> {

    private addDuration(date: Date, duration: IDuration): Date {
        const result = new Date(date.getTime());
        switch (duration.unit) {
            case TemporalUnit.days:    result.setUTCDate(result.getUTCDate() + duration.amount); break;
            case TemporalUnit.weeks:   result.setUTCDate(result.getUTCDate() + duration.amount * 7); break;
            case TemporalUnit.hours:   result.setUTCHours(result.getUTCHours() + duration.amount); break;
            case TemporalUnit.minutes: result.setUTCMinutes(result.getUTCMinutes() + duration.amount); break;
            case TemporalUnit.seconds: result.setUTCSeconds(result.getUTCSeconds() + duration.amount); break;
            default: throw new Error(`Unsupported temporal unit: ${duration.unit}`);
        }
        return result;
    }

    /**
     * The last millisecond of the calendar quarter, at the host's UTC offset (in minutes)
     */
    private endOfQuarter(date: Date, utcOffset: number): Date {
        const offsetMs = utcOffset * 60 * 1000;
        const local = new Date(date.getTime() + offsetMs);
        const nextQuarterMonth = (Math.floor(local.getUTCMonth() / 3) + 1) * 3;
        return new Date(Date.UTC(local.getUTCFullYear(), nextQuarterMonth, 1) - 1 - offsetMs);
    }

    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IPaymentRequest, _state: unknown, now: string, utcOffset: number): Promise<IPPaymentResponse> {
        const netSaleRevenue = request.netSaleRevenue;
        const sublicensingRevenue = request.sublicensingRevenue;
        if (netSaleRevenue.currencyCode !== sublicensingRevenue.currencyCode) {
            throw new Error('Net sale and sublicensing revenue must use the same currency.');
        }
        const royaltiesAmount = netSaleRevenue.doubleValue * data.royaltyRate / 100.0;
        const sublicensingAmount = sublicensingRevenue.doubleValue * data.sublicensingRoyaltyRate / 100.0;
        const totalAmountValue = royaltiesAmount + sublicensingAmount;

        let dueBy: Date;
        if (request.permissionGrantedBy) {
            dueBy = this.addDuration(new Date(request.permissionGrantedBy), data.paymentPeriodWithPermission as IDuration);
        } else {
            dueBy = this.addDuration(this.endOfQuarter(new Date(now), utcOffset), data.paymentPeriod as IDuration);
        }

        return {
            result: {
                $class: 'org.accordproject.ippayment@0.3.0.PayOut',
                $timestamp: now,
                totalAmount: monetary(totalAmountValue, netSaleRevenue.currencyCode),
                dueBy: dueBy.toISOString(),
            },
        };
    }
}

export default IPPaymentLogic;
