import type { ITemplateModel, ILateDeliveryAndPenaltyRequest, ILateDeliveryAndPenaltyResponse, IPaymentObligationEvent } from './generated/org.accordproject.latedeliveryandpenalty@0.2.0';
import type { IDuration } from './generated/org.accordproject.time@0.3.0';
import type { IMonetaryAmount, CurrencyCode } from './generated/org.accordproject.money@0.3.0';

type LateDeliveryAndPenaltyResult = {
    result: ILateDeliveryAndPenaltyResponse;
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

function durationToDays(duration: IDuration): number {
    switch (duration.unit) {
        case TemporalUnit.days: return duration.amount;
        case TemporalUnit.weeks: return duration.amount * 7;
        case TemporalUnit.hours: return duration.amount / 24;
        default: throw new Error(`Cannot convert ${duration.unit} to days`);
    }
}

function monetary(doubleValue: number, currencyCode: CurrencyCode): IMonetaryAmount {
    return {
        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
        doubleValue,
        currencyCode,
    };
}

// @ts-ignore TemplateLogic is injected by the runtime
class LateDeliveryAndPenaltyLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: ILateDeliveryAndPenaltyRequest, _state: unknown, now: string): Promise<LateDeliveryAndPenaltyResult> {
        const currentTime = new Date(now);
        const agreed = new Date(request.agreedDelivery);
        const currencyCode = request.goodsValue.currencyCode;

        if (agreed >= currentTime) {
            throw new Error('Cannot exercise late delivery before delivery date');
        }

        if (data.forceMajeure && request.forceMajeure) {
            return {
                result: {
                    $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.LateDeliveryAndPenaltyResponse',
                    $timestamp: now,
                    penalty: monetary(0, currencyCode),
                    buyerMayTerminate: true,
                },
                events: [],
            };
        }

        const diffMs = currentTime.getTime() - agreed.getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24);
        const penaltyDurationDays = durationToDays(data.penaltyDuration);
        const diffRatio = diffDays / penaltyDurationDays;
        const goodsValue = request.goodsValue.doubleValue;
        const penalty = diffRatio * (data.penaltyPercentage / 100.0) * goodsValue;
        const cap = (data.capPercentage / 100.0) * goodsValue;
        const capped = Math.min(penalty, cap);
        const cappedAmount = monetary(capped, currencyCode);
        const terminationDays = durationToDays(data.termination);
        const buyerMayTerminate = diffDays > terminationDays;

        const event: IPaymentObligationEvent = {
            $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.PaymentObligationEvent',
            $timestamp: now,
            amount: cappedAmount,
            description: `${data.seller} should pay penalty amount to ${data.buyer}`,
        };

        return {
            result: {
                $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.LateDeliveryAndPenaltyResponse',
                $timestamp: now,
                penalty: cappedAmount,
                buyerMayTerminate,
            },
            events: [event],
        };
    }
}

export default LateDeliveryAndPenaltyLogic;
