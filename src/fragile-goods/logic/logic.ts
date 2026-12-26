import {
    IDeliveryUpdate,
    IPayOut,
    IFragileGoodsEvent,
    ITemplateModel,
} from "./generated/org.accordproject.fragilegoods@0.2.0";
import type { IDuration } from './generated/org.accordproject.time@0.3.0';
import { IMonetaryAmount, CurrencyCode } from './generated/org.accordproject.money@0.3.0';

type FragileGoodsResponse = {
    result: IPayOut;
    events: IFragileGoodsEvent[];
};

function monetary(doubleValue: number, currencyCode: CurrencyCode): IMonetaryAmount {
    return {
        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
        doubleValue,
        currencyCode,
    };
}

// @ts-ignore TemplateLogic is imported by the runtime
class FragileGoodsLogic extends TemplateLogic<ITemplateModel> {

    private durationToMs(d: IDuration): number {
        const MS: Record<string, number> = {
            seconds: 1000,
            minutes: 60000,
            hours: 3600000,
            days: 86400000,
            weeks: 604800000,
        };
        return d.amount * MS[d.unit];
    }

    // @ts-ignore now is passed by the runtime
    async trigger(
        data: ITemplateModel,
        request: IDeliveryUpdate,
        _state: unknown,
        now: string
    ): Promise<FragileGoodsResponse> {
        // Start with the delivery price
        let amount = data.deliveryPrice.doubleValue;
        const currency = data.deliveryPrice.currencyCode;

        // Count accelerometer violations (readings outside [min, max])
        const violations = request.accelerometerReadings.filter(
            (r) => r > data.accelerationMax || r < data.accelerationMin
        );
        const shockCount = violations.length;

        // Subtract breach penalty per violation
        amount = amount - shockCount * data.accelerationBreachPenalty.doubleValue;

        // If not ARRIVED or no finish time, return early with the adjusted amount
        if (request.status !== "ARRIVED" || !request.finishTime) {
            const result: IPayOut = {
                $class: "org.accordproject.fragilegoods@0.2.0.PayOut",
                $timestamp: now,
                paymentAmount: monetary(amount, currency),
            };
            return { result, events: [] };
        }

        // Calculate late delivery penalty
        const finishTime = new Date(request.finishTime);
        const startTime = new Date(request.startTime);
        const deliveryDurationMs = finishTime.getTime() - startTime.getTime();
        const limitDurationMs = this.durationToMs(data.deliveryLimitDuration as unknown as IDuration);

        if (deliveryDurationMs > limitDurationMs) {
            amount = amount - data.lateDeliveryPenalty.doubleValue;
        }

        const event: IFragileGoodsEvent = {
            $class: "org.accordproject.fragilegoods@0.2.0.FragileGoodsEvent",
            $timestamp: now,
            paymentAmount: monetary(amount, currency),
        };

        const result: IPayOut = {
            $class: "org.accordproject.fragilegoods@0.2.0.PayOut",
            $timestamp: now,
            paymentAmount: monetary(amount, currency),
        };

        return { result, events: [event] };
    }
}

export default FragileGoodsLogic;
