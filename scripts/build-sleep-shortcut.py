"""Build an unsigned personal Shortcut. Sign it with Apple's 'shortcuts sign'."""
import plistlib
import sys
from pathlib import Path
from uuid import uuid4


def uid():
    return str(uuid4()).upper()


actions = []


def add(name, output=None, **parameters):
    if output:
        parameters["UUID"] = uid()
    actions.append({
        "WFWorkflowActionIdentifier": "is.workflow.actions." + name,
        "WFWorkflowActionParameters": parameters,
    })
    if output:
        return {
            "Type": "ActionOutput",
            "OutputUUID": parameters["UUID"],
            "OutputName": output,
        }


def state(kind, value):
    return {"WFSerializationType": kind, "Value": value}


def text(*parts):
    string = ""
    attachments = {}
    for part in parts:
        if isinstance(part, dict):
            offset = len(string.encode("utf-16-le")) // 2
            attachments[f"{{{offset}, 1}}"] = part
            string += "\ufffc"
        else:
            string += part
    value = {"string": string}
    if attachments:
        value["attachmentsByRange"] = attachments
    return state("WFTextTokenString", value)


def attachment(value):
    return state("WFTextTokenAttachment", value)


def fields(*items):
    return state("WFDictionaryFieldValue", {
        "WFDictionaryFieldValueItems": [
            {"WFItemType": 0, "WFKey": text(key), "WFValue": text(*value)}
            for key, value in items
        ],
    })


url = add("gettext", "Text", WFTextActionText="https://你的本地上传地址")
credential = add("gettext", "Text", WFTextActionText="life_你的睡眠上传凭证")
sample_list = add(
    "filter.health.quantity", "Health Samples",
    WFContentItemFilter=state("WFContentPredicateTableTemplate", {
        "WFActionParameterFilterPrefix": 1,
        "WFContentPredicateBoundedDate": False,
        "WFActionParameterFilterTemplates": [
            {"Bounded": True, "Operator": 4, "Property": "Type", "Removable": False,
             "Values": {"Enumeration": state("WFStringSubstitutableState", "Sleep")}},
            {"Bounded": True, "Operator": 1001, "Property": "Start Date", "Removable": True,
             "Values": {"Number": "2", "Unit": 16384}},
        ],
    }),
    WFContentItemSortProperty="Start Date",
    WFContentItemSortOrder="Latest First",
    WFContentItemLimitEnabled=True,
    WFContentItemLimitNumber=500,
)
group = uid()
repeat_item = {"Type": "Variable", "VariableName": "Repeat Item"}
add("repeat.each", GroupingIdentifier=group, WFControlFlowMode=0,
    WFInput=attachment(sample_list))


def detail(name):
    return add("properties.health.quantity", name, WFContentItemPropertyName=name,
               WFInput=attachment(repeat_item))


def iso(value):
    return add("format.date", "Formatted Date", WFDate=text(value),
               WFDateFormatStyle="Custom", WFDateFormat="Custom",
               WFDateFormatString="yyyy-MM-dd'T'HH:mm:ssXXXXX")


start = iso(detail("Start Date"))
end = iso(detail("End Date"))
stage = detail("Value")
source = detail("Source")
add("gettext", "Text", WFTextActionText=text(start, "|", end, "|", stage, "|", source))
repeat_result = add("repeat.each", "Repeat Results", GroupingIdentifier=group,
                    WFControlFlowMode=2)
lines = add("text.combine", "Combined Text", text=text(repeat_result),
            WFTextSeparator="New Lines")
add("downloadurl", "Contents of URL", WFURL=text(url), WFHTTPMethod="POST",
    WFHTTPBodyType="JSON",
    WFHTTPHeaders=fields(("Authorization", ("Bearer ", credential)),
                         ("Content-Type", ("application/json",))),
    WFJSONValues=fields(("shortcutRows", (lines,))))

workflow = {
    "WFWorkflowName": "Life OS 睡眠自动同步",
    "WFWorkflowActions": actions,
    "WFWorkflowClientVersion": "2700.0.4",
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowIcon": {"WFWorkflowIconGlyphNumber": 61440,
                       "WFWorkflowIconStartColor": 431817727},
    "WFWorkflowImportQuestions": [
        {"ActionIndex": 0, "ParameterKey": "WFTextActionText",
         "Prompt": "粘贴 Life OS 睡眠上传地址"},
        {"ActionIndex": 1, "ParameterKey": "WFTextActionText",
         "Prompt": "粘贴 Life OS 睡眠上传凭证"},
    ],
    "WFWorkflowOutputContentItemClasses": [],
    "WFWorkflowTypes": [],
}
Path(sys.argv[1]).write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY))
