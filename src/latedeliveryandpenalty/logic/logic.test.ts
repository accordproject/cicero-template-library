// @ts-nocheck
declare global {
    var TemplateLogic: any;
    var EngineResponse: any;
    var InitResponse: any;
}
(global as any).TemplateLogic = class TemplateLogic<T, S = undefined> {
    async trigger(data: T, request: any, state?: S): Promise<any> { return {}; }
};
(global as any).EngineResponse = class EngineResponse<S> {};
(global as any).InitResponse = class InitResponse<S> {};

import { vi } from 'vitest';
import LateDeliveryAndPenaltyLogic from './logic';
import { ITemplateModel, ILateDeliveryAndPenaltyRequest } from './generated/org.accordproject.latedeliveryandpenalty@0.2.0';

describe('LateDeliveryAndPenaltyLogic', () => {
    let logic: LateDeliveryAndPenaltyLogic;
    let model: ITemplateModel;
    let pastDate: Date;

    beforeEach(() => {
        logic = new LateDeliveryAndPenaltyLogic();
        pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 14);
        model = {
            $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            buyer: 'Alice',
            seller: 'Bob',
            forceMajeure: true,
            penaltyDuration: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 7, unit: 'days' },
            penaltyPercentage: 10.5,
            capPercentage: 55,
            termination: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 60, unit: 'days' },
            fractionalPart: 'days',
        };
    });

    describe('trigger', () => {
        it('should return penalty=0 and buyerMayTerminate=true when force majeure applies to both', async () => {
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: true,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request);
            expect(result.result.penalty.doubleValue).toBe(0);
            expect(result.result.penalty.currencyCode).toBe('USD');
            expect(result.result.buyerMayTerminate).toBe(true);
        });

        it('should calculate penalty when no force majeure', async () => {
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: false,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request);
            expect(result.result.penalty.doubleValue).toBeGreaterThan(0);
            expect(result.events).toHaveLength(1);
        });

        it('should throw if agreed delivery is in the future', async () => {
            const futureDate = new Date();
            futureDate.setFullYear(futureDate.getFullYear() + 1);
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: false,
                agreedDelivery: futureDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            await expect(logic.trigger(model, request)).rejects.toThrow();
        });
    });

    describe('fractionalPart rounding', () => {
        const agreedDelivery = new Date('2026-01-01T00:00:00.000Z');
        let baseModel: ITemplateModel;

        beforeEach(() => {
            vi.useFakeTimers();
            baseModel = {
                $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.TemplateModel',
                $identifier: 'test-id',
                clauseId: 'test-id',
                buyer: 'Alice',
                seller: 'Bob',
                forceMajeure: false,
                penaltyDuration: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 1, unit: 'days' },
                penaltyPercentage: 10,
                capPercentage: 50,
                termination: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 10, unit: 'days' },
                fractionalPart: 'days',
            };
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        const makeRequest = (goodsDoubleValue = 10000): ILateDeliveryAndPenaltyRequest => ({
            $class: 'org.accordproject.latedeliveryandpenalty@0.2.0.LateDeliveryAndPenaltyRequest',
            $timestamp: new Date(),
            forceMajeure: false,
            agreedDelivery,
            goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: goodsDoubleValue, currencyCode: 'USD' },
        });

        it.each([
            ['0.5 days -> 1000', '2026-01-01T12:00:00.000Z', 1000],
            ['1.2 days -> 2000', '2026-01-02T04:48:00.000Z', 2000],
            ['2.8 days -> 3000', '2026-01-03T19:12:00.000Z', 3000],
            ['exactly 2 days -> 2000', '2026-01-03T00:00:00.000Z', 2000],
            ['9 days -> 5000 (capped)', '2026-01-10T00:00:00.000Z', 5000],
        ])('rounds up partial days (%s)', async (_label, nowIso, expectedPenalty) => {
            vi.setSystemTime(new Date(nowIso));
            const result = await logic.trigger(baseModel, makeRequest());
            expect(result.result.penalty.doubleValue).toBeCloseTo(expectedPenalty);
        });

        it('rounds up fractionalPart (days) rather than whole penaltyDuration (2 days)', async () => {
            vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));
            const twoDayModel: ITemplateModel = {
                ...baseModel,
                penaltyDuration: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 2, unit: 'days' },
            };
            const result = await logic.trigger(twoDayModel, makeRequest());
            expect(result.result.penalty.doubleValue).toBe(500);
        });

        it('rounds up fractionalPart when unit is hours', async () => {
            vi.setSystemTime(new Date('2026-01-01T01:30:00.000Z'));
            const hoursModel: ITemplateModel = {
                ...baseModel,
                fractionalPart: 'hours',
            };
            const result = await logic.trigger(hoursModel, makeRequest(24000));
            expect(result.result.penalty.doubleValue).toBe(200);
        });

        it('uses unrounded elapsed days for termination boundary', async () => {
            vi.setSystemTime(new Date('2026-01-10T12:00:00.000Z')); // 9.5 days (rounds up to 10 for penalty)
            const beforeBoundary = await logic.trigger(baseModel, makeRequest());
            expect(beforeBoundary.result.buyerMayTerminate).toBe(false);

            vi.setSystemTime(new Date('2026-01-11T00:00:00.000Z')); // exactly 10 days
            const atBoundary = await logic.trigger(baseModel, makeRequest());
            expect(atBoundary.result.buyerMayTerminate).toBe(false);

            vi.setSystemTime(new Date('2026-01-11T00:00:00.001Z')); // just over 10 days
            const afterBoundary = await logic.trigger(baseModel, makeRequest());
            expect(afterBoundary.result.buyerMayTerminate).toBe(true);
        });
    });
});
