import type { ITemplateModel, ILateInvoiceRequest, ILateInvoiceResponse, IPaymentObligationEvent } from './generated/org.accordproject.lateinvoicewithpayment@0.2.0';
import type { IDuration } from './generated/org.accordproject.time@0.3.0';

type LateInvoicePaymentResponse = {
    result: ILateInvoiceResponse;
    events: IPaymentObligationEvent[];
};

type DurationUnit = IDuration['unit'];

const TemporalUnit = {
    seconds: 'seconds' as DurationUnit,
    minutes: 'minutes' as DurationUnit,
    hours: 'hours' as DurationUnit,
    days: 'days' as DurationUnit,
    weeks: 'weeks' as DurationUnit,
};

// @ts-ignore TemplateLogic is injected by the runtime
class LateInvoiceWithPaymentLogic extends TemplateLogic<ITemplateModel> {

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

    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: ILateInvoiceRequest, _state: unknown, now: string): Promise<LateInvoicePaymentResponse> {
        const currentTime = new Date(now);
        const terminationDate = this.addDuration(new Date(request.invoiceDue), data.maximumDelay);

        if (currentTime >= terminationDate) {
            return {
                result: {
                    $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.LateInvoiceResponse',
                    $timestamp: now,
                    paymentRequired: false,
                    cause: `Invoice delivered after the maximum delay of ${data.maximumDelay.amount} ${data.maximumDelay.unit}`,
                },
                events: [],
            };
        }

        const event: IPaymentObligationEvent = {
            $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.PaymentObligationEvent',
            $timestamp: now,
            amount: request.amountDue,
            description: `${data.purchaser} should pay invoice amount to ${data.supplier}`,
        };

        return {
            result: {
                $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.LateInvoiceResponse',
                $timestamp: now,
                paymentRequired: true,
            },
            events: [event],
        };
    }
}

export default LateInvoiceWithPaymentLogic;
