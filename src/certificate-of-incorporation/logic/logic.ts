import { ITemplateModel, IIncorporationEvent } from "./generated/org.accordproject.certificateofincorporation@0.1.0";

// Inline type from org.accordproject.signature@0.2.0
interface IContractSigned {
    $class: string;
    $timestamp?: Date;
    contract: string;
}

type IncorporationResponse = {
    result: {
        $class: string;
        $timestamp: string;
    };
    events: IIncorporationEvent[];
};

// @ts-ignore TemplateLogic is imported by the runtime
class CertificateOfIncorporationLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IContractSigned, _state: unknown, now: string): Promise<IncorporationResponse> {
        const event: IIncorporationEvent = {
            $class: 'org.accordproject.certificateofincorporation@0.1.0.IncorporationEvent',
            $timestamp: now,
            companyName: data.companyName,
            incorporationDate: data.incorporationDate,
            authorizedShareCapital: data.authorizedShareCapital,
            parValue: data.parValue
        };

        return {
            result: {
                $class: 'org.accordproject.runtime@0.2.0.Response',
                $timestamp: now
            },
            events: [event]
        };
    }
}

export default CertificateOfIncorporationLogic;
