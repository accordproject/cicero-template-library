// @ts-nocheck
declare global {
    var TemplateLogic: any;
    var EngineResponse: any;
    var InitResponse: any;
}
(global as any).TemplateLogic = class TemplateLogic<T, S> {
    async trigger(data: T, request: any, state?: S): Promise<any> { return {}; }
};
(global as any).EngineResponse = class EngineResponse<S> {};
(global as any).InitResponse = class InitResponse<S> {};

import EatApplesLogic from './logic';
import { ITemplateModel, IFood } from './generated/org.accordproject.eatapples@0.2.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('EatApplesLogic', () => {
    let logic: EatApplesLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new EatApplesLogic();
        model = {
            $class: 'org.accordproject.eatapples@0.2.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            employee: 'John',
            company: 'Acme',
            tax: 10.0,
        };
    });

    describe('trigger', () => {
        it('should approve eating an apple and bill correctly', async () => {
            const request: IFood = {
                $class: 'org.accordproject.eatapples@0.2.0.Food',
                $timestamp: new Date(),
                produce: 'apple',
                price: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1.49, currencyCode: 'USD' },
            };
            const response = await logic.trigger(model, request, undefined, hostTime());
            expect(response.result.notice).toBe('Very healthy!');
            expect(response.events).toHaveLength(1);
            const bill = response.events[0] as any;
            expect(bill.billTo).toBe('John');
            expect(bill.amount.doubleValue).toBeCloseTo(1.49 * 1.1);
            expect(bill.amount.currencyCode).toBe('USD');
        });

        it('should fire employee for eating non-apple produce', async () => {
            const request: IFood = {
                $class: 'org.accordproject.eatapples@0.2.0.Food',
                $timestamp: new Date(),
                produce: 'banana',
                price: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 0.99, currencyCode: 'USD' },
            };
            const response = await logic.trigger(model, request, undefined, hostTime());
            expect(response.result.notice).toBe("You're fired!");
            expect(response.events).toHaveLength(0);
        });
    });
});
