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

import EmptyContractLogic from './logic';
import { ITemplateModel, IEmptyRequest } from './generated/org.accordproject.emptycontract@0.1.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('EmptyContractLogic', () => {
    let logic: EmptyContractLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new EmptyContractLogic();
        model = {
            $class: 'org.accordproject.emptycontract@0.1.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
        };
    });

    describe('trigger', () => {
        it('should return an empty response', async () => {
            const request: IEmptyRequest = {
                $class: 'org.accordproject.emptycontract@0.1.0.EmptyRequest',
                $timestamp: new Date(),
            };
            const response = await logic.trigger(model, request, undefined, hostTime());
            expect(response.result.$class).toBe('org.accordproject.emptycontract@0.1.0.EmptyResponse');
            // DateTime values are ISO 8601 strings
            expect(new Date(response.result.$timestamp).toISOString()).toBe(response.result.$timestamp);
        });
    });
});
