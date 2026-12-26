import { ITemplateModel, IMyRequest, IMyResponse } from './generated/org.accordproject.helloworldstate@0.1.0';

// Inline HelloWorldState since it comes from the generated file
interface IHelloWorldState {
    $class: string;
    $identifier: string;
    counter: number;
}

interface HelloWorldStateEngineResponse extends EngineResponse<IHelloWorldState> {
    result: IMyResponse;
    state: IHelloWorldState;
    events: never[];
}

// @ts-ignore TemplateLogic is injected by the runtime
class HelloWorldStateLogic extends TemplateLogic<ITemplateModel, IHelloWorldState> {

    // @ts-ignore InitResponse is injected by the runtime
    async init(data: ITemplateModel): Promise<InitResponse<IHelloWorldState>> {
        return {
            state: {
                $class: 'org.accordproject.helloworldstate@0.1.0.HelloWorldState',
                $identifier: data.$identifier,
                counter: 0,
            },
        };
    }

    // @ts-ignore now is passed by the runtime
    async trigger(
        data: ITemplateModel,
        request: IMyRequest,
        state: IHelloWorldState,
        now: string
    ): Promise<HelloWorldStateEngineResponse> {
        const currentCounter = state.counter;
        return {
            result: {
                $class: 'org.accordproject.helloworldstate@0.1.0.MyResponse',
                $timestamp: now,
                output: `Hello ${data.name} ${request.input}(${currentCounter})`,
            },
            state: {
                $class: 'org.accordproject.helloworldstate@0.1.0.HelloWorldState',
                $identifier: state.$identifier,
                counter: currentCounter + 1,
            },
            events: [],
        };
    }
}

export default HelloWorldStateLogic;
