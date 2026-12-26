import { IMyRequest, IMyResponse, ITemplateModel } from "./generated/org.accordproject.helloworld@0.1.0";

type HelloWorldResponse = {
    result: IMyResponse;
}

// @ts-ignore
class HelloWorldLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IMyRequest, _state: unknown, now: string): Promise<HelloWorldResponse> {
        return {
            result: {
                output: `Hello ${data.name} ${request.input}`,
                $timestamp: now,
                $class: 'org.accordproject.helloworld@0.1.0.MyResponse'
            }
        };
    }
}

export default HelloWorldLogic;
