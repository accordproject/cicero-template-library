// @ts-nocheck - Suppress type checking for runtime mocks
declare global {
    var TemplateLogic: any;
}

// Mock runtime globals BEFORE importing logic
(global as any).TemplateLogic = class TemplateLogic<T> {
    async trigger(data: T, request: any): Promise<any> { return {}; }
};

// Import AFTER mocks are set up
import DemandForecastLogic from './logic';
import { ITemplateModel, IForecastRequest } from './generated/org.accordproject.demandforecast@0.1.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('DemandForecastLogic', () => {
    let logic: DemandForecastLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new DemandForecastLogic();
        model = {
            $class: 'org.accordproject.demandforecast@0.1.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            purchaser: 'ACME Corp',
            supplier: 'Widget Co',
            effectiveDate: new Date('2023-01-01T00:00:00Z'),
            minimumPercentage: 75.0
        };
    });

    describe('trigger', () => {
        it('should take the year and quarter from the time of the request, at the UTC offset', async () => {
            const request = { $class: 'org.accordproject.demandforecast@0.1.0.ForecastRequest', supplyForecast: 1200.0 } as any;
            const at = async (utcOffset: number) => (await logic.trigger(model, request, undefined, '2025-12-31T20:00:00.000Z', utcOffset)).result;
            expect(await at(0)).toMatchObject({ year: 2025, quarter: 4, $timestamp: '2025-12-31T20:00:00.000Z' });
            expect(await at(330)).toMatchObject({ year: 2026, quarter: 1 });
            expect(await at(-300)).toMatchObject({ year: 2025, quarter: 4 });
        });

        it('should compute requiredPurchase as minimumPercentage of supplyForecast', async () => {
            const request: IForecastRequest = {
                $class: 'org.accordproject.demandforecast@0.1.0.ForecastRequest',
                $timestamp: new Date(),
                supplyForecast: 1200.0
            };
            const result = await logic.trigger(model, request, undefined, hostTime(), 0);

            expect(result.result).toHaveProperty('$class', 'org.accordproject.demandforecast@0.1.0.BindingResponse');
            expect(result.result).toHaveProperty('$timestamp');
            expect(result.result.requiredPurchase).toBeCloseTo(900.0, 5);
        });

        it('should compute correct quarter from current date', async () => {
            const request: IForecastRequest = {
                $class: 'org.accordproject.demandforecast@0.1.0.ForecastRequest',
                $timestamp: new Date(),
                supplyForecast: 1000.0
            };
            const result = await logic.trigger(model, request, undefined, hostTime(), 0);

            expect(result.result.quarter).toBeGreaterThanOrEqual(1);
            expect(result.result.quarter).toBeLessThanOrEqual(4);
            expect(result.result.year).toBe(new Date().getFullYear());
        });

        it('should handle zero supplyForecast', async () => {
            const request: IForecastRequest = {
                $class: 'org.accordproject.demandforecast@0.1.0.ForecastRequest',
                $timestamp: new Date(),
                supplyForecast: 0.0
            };
            const result = await logic.trigger(model, request, undefined, hostTime(), 0);

            expect(result.result.requiredPurchase).toBe(0.0);
        });

        it('should handle 100% minimumPercentage', async () => {
            model.minimumPercentage = 100.0;
            const request: IForecastRequest = {
                $class: 'org.accordproject.demandforecast@0.1.0.ForecastRequest',
                $timestamp: new Date(),
                supplyForecast: 500.0
            };
            const result = await logic.trigger(model, request, undefined, hostTime(), 0);

            expect(result.result.requiredPurchase).toBeCloseTo(500.0, 5);
        });
    });
});
