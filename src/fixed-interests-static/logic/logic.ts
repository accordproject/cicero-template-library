import { ITemplateModel, IFixedInterestsStaticRequest, IFixedInterestsStaticResponse } from "./generated/org.accordproject.fixedinterestsstatic@0.2.0";

type FixedInterestsStaticResponse = {
    result: IFixedInterestsStaticResponse;
};

// @ts-ignore TemplateLogic is imported by the runtime
class FixedInterestsStaticLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IFixedInterestsStaticRequest, _state: unknown, now: string): Promise<FixedInterestsStaticResponse> {
        return {
            result: {
                output: `loan for the amount of ${data.loanAmount}`,
                $timestamp: now,
                $class: 'org.accordproject.fixedinterestsstatic@0.2.0.FixedInterestsStaticResponse'
            }
        };
    }
}

export default FixedInterestsStaticLogic;
