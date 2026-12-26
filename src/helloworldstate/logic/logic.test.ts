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

import HelloWorldStateLogic from './logic';
import { ITemplateModel, IMyRequest } from './generated/org.accordproject.helloworldstate@0.1.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('HelloWorldStateLogic', () => {
    let logic: HelloWorldStateLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new HelloWorldStateLogic();
        model = {
            $class: 'org.accordproject.helloworldstate@0.1.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            name: 'World',
        };
    });

    describe('init', () => {
        it('should initialize counter to 0', async () => {
            const result = await logic.init(model);
            expect((result.state as any).counter).toBe(0);
            expect((result.state as any).$class).toBe('org.accordproject.helloworldstate@0.1.0.HelloWorldState');
        });
    });

    describe('trigger', () => {
        it('should return a greeting with the current counter value', async () => {
            const request: IMyRequest = {
                $class: 'org.accordproject.helloworldstate@0.1.0.MyRequest',
                $timestamp: new Date(),
                input: 'Accord Project',
            };
            const state = { $class: 'org.accordproject.helloworldstate@0.1.0.HelloWorldState', $identifier: 'test-id', counter: 0 };
            const result = await logic.trigger(model, request, state, hostTime());
            expect(result.result.output).toContain('Hello World Accord Project');
            expect(result.result.output).toContain('0');
        });

        it('should increment the counter after each trigger', async () => {
            const request: IMyRequest = {
                $class: 'org.accordproject.helloworldstate@0.1.0.MyRequest',
                $timestamp: new Date(),
                input: 'test',
            };
            const state = { $class: 'org.accordproject.helloworldstate@0.1.0.HelloWorldState', $identifier: 'test-id', counter: 5 };
            const result = await logic.trigger(model, request, state, hostTime());
            expect((result.state as any).counter).toBe(6);
        });
    });
});
